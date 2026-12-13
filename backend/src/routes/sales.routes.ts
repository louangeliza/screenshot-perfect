import { MovementType, PaymentMethod, Prisma, Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRoles, requireStore } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

export const salesRouter = Router();
salesRouter.use(requireAuth, requireStore);

const saleInput = z.object({
  items: z.array(z.object({
    productId: z.string().min(1),
    quantity: z.coerce.number().int().positive(),
  })).min(1),
  discount: z.coerce.number().nonnegative().default(0),
  payment: z.nativeEnum(PaymentMethod),
  tendered: z.coerce.number().nonnegative().optional(),
}).refine((value) => new Set(value.items.map((item) => item.productId)).size === value.items.length, {
  message: "Each product can only appear once in a sale",
  path: ["items"],
});

const saleInclude = {
  cashier: { select: { id: true, name: true, email: true } },
  items: { include: { product: { select: { id: true, sku: true, unit: true } } } },
} satisfies Prisma.SaleInclude;

salesRouter.get("/", async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const paymentValue = req.query.payment ? String(req.query.payment).toUpperCase().replaceAll(" ", "_") : undefined;
    if (paymentValue && !Object.values(PaymentMethod).includes(paymentValue as PaymentMethod)) {
      res.status(400).json({ success: false, message: "Invalid payment method" });
      return;
    }
    const from = req.query.from ? new Date(String(req.query.from)) : undefined;
    const to = req.query.to ? new Date(String(req.query.to)) : undefined;
    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
      res.status(400).json({ success: false, message: "Invalid date filter" });
      return;
    }
    const where: Prisma.SaleWhereInput = {
      storeId: req.storeId!,
      ...(paymentValue ? { payment: paymentValue as PaymentMethod } : {}),
      ...(req.query.cashierId ? { cashierId: String(req.query.cashierId) } : {}),
      ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
      ...(req.query.search ? { id: { contains: String(req.query.search), mode: "insensitive" } } : {}),
    };
    const [items, total] = await prisma.$transaction([
      prisma.sale.findMany({ where, include: saleInclude, orderBy: { date: "desc" }, skip: (page - 1) * limit, take: limit }),
      prisma.sale.count({ where }),
    ]);
    res.json({ success: true, data: items, pagination: { page, limit, total } });
  } catch (error) { next(error); }
});

salesRouter.get("/:id", async (req, res, next) => {
  try {
    const sale = await prisma.sale.findUnique({ where: { id: req.params.id, storeId: req.storeId! }, include: saleInclude });
    if (!sale) {
      res.status(404).json({ success: false, message: "Sale not found" });
      return;
    }
    res.json({ success: true, data: sale });
  } catch (error) { next(error); }
});

salesRouter.post("/", requireRoles(Role.ADMINISTRATOR, Role.MANAGER, Role.CASHIER), async (req, res, next) => {
  try {
    const parsed = saleInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid sale data", errors: parsed.error.flatten() });
      return;
    }
    const { items, discount, payment, tendered } = parsed.data;
    const result = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: { id: { in: items.map((item) => item.productId) }, storeId: req.storeId!, archived: false },
      });
      if (products.length !== items.length) return { error: "PRODUCT_NOT_FOUND" as const };
      const byId = new Map(products.map((product) => [product.id, product]));
      for (const item of items) {
        const product = byId.get(item.productId)!;
        if (product.stock < item.quantity) return { error: "INSUFFICIENT_STOCK" as const, product: product.name };
      }
      const subtotal = items.reduce((sum, item) => {
        const product = byId.get(item.productId)!;
        return sum.plus(product.price.mul(item.quantity));
      }, new Prisma.Decimal(0));
      const discountAmount = new Prisma.Decimal(discount);
      if (discountAmount.greaterThan(subtotal)) return { error: "INVALID_DISCOUNT" as const };
      const settings = await tx.storeSettings.findUnique({ where: { storeId: req.storeId! } });
      const taxRate = settings?.taxRate ?? new Prisma.Decimal(0);
      const taxable = subtotal.minus(discountAmount);
      const tax = taxable.mul(taxRate).div(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
      const total = taxable.plus(tax);
      const amountTendered = payment === PaymentMethod.CASH ? new Prisma.Decimal(tendered ?? 0) : total;
      if (payment === PaymentMethod.CASH && amountTendered.lessThan(total)) return { error: "INSUFFICIENT_PAYMENT" as const };

      for (const item of items) {
        const updated = await tx.product.updateMany({
          where: { id: item.productId, storeId: req.storeId!, archived: false, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity } },
        });
        if (updated.count !== 1) throw new Error(`SALE_INSUFFICIENT_STOCK:${byId.get(item.productId)!.name}`);
      }
      const sale = await tx.sale.create({
        data: {
          storeId: req.storeId!, cashierId: req.authUser!.id, subtotal, discount: discountAmount, tax, total,
          payment, tendered: amountTendered,
          items: { create: items.map((item) => {
            const product = byId.get(item.productId)!;
            return { productId: product.id, name: product.name, quantity: item.quantity, price: product.price, cost: product.cost };
          }) },
        },
        include: saleInclude,
      });
      for (const item of items) {
        await tx.stockMovement.create({
          data: {
            storeId: req.storeId!, productId: item.productId, userId: req.authUser!.id, type: MovementType.SALE,
            quantity: -item.quantity, note: `Sale ${sale.id}`,
          },
        });
      }
      return { sale };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("error" in result && result.error) {
      const failures = {
        PRODUCT_NOT_FOUND: { status: 400, message: "One or more products were not found or are archived" },
        INSUFFICIENT_STOCK: { status: 409, message: `Insufficient stock for ${"product" in result ? result.product : "one or more products"}` },
        INVALID_DISCOUNT: { status: 400, message: "Discount cannot exceed the subtotal" },
        INSUFFICIENT_PAYMENT: { status: 400, message: "Cash received must cover the sale total" },
      };
      const failure = failures[result.error];
      res.status(failure.status).json({ success: false, message: failure.message });
      return;
    }
    res.status(201).json({ success: true, data: result.sale, message: "Sale completed" });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("SALE_INSUFFICIENT_STOCK:")) {
      res.status(409).json({ success: false, message: `Insufficient stock for ${error.message.slice("SALE_INSUFFICIENT_STOCK:".length)}` });
      return;
    }
    next(error);
  }
});

salesRouter.post("/:id/refund", requireRoles(Role.ADMINISTRATOR, Role.MANAGER), async (req, res, next) => {
  try {
    const parsed = z.object({ reason: z.string().trim().min(1).max(500) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "A refund reason is required" });
      return;
    }
    const result = await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({ where: { id: req.params.id, storeId: req.storeId! }, include: { items: true } });
      if (!sale) return { error: "NOT_FOUND" as const };
      if (!sale.refunded.equals(0)) return { error: "ALREADY_REFUNDED" as const };
      await tx.sale.update({ where: { id: sale.id, storeId: req.storeId! }, data: { refunded: sale.total } });
      for (const item of sale.items) {
        await tx.product.updateMany({ where: { id: item.productId, storeId: req.storeId! }, data: { stock: { increment: item.quantity } } });
        await tx.stockMovement.create({
          data: {
            storeId: req.storeId!, productId: item.productId, userId: req.authUser!.id, type: MovementType.RETURN,
            quantity: item.quantity, note: `Refund for sale ${sale.id}: ${parsed.data.reason}`,
          },
        });
      }
      return { sale: await tx.sale.findUnique({ where: { id: sale.id, storeId: req.storeId! }, include: saleInclude }) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if ("error" in result && result.error) {
      const failure = result.error === "NOT_FOUND"
        ? { status: 404, message: "Sale not found" }
        : { status: 409, message: "This sale has already been refunded" };
      res.status(failure.status).json({ success: false, message: failure.message });
      return;
    }
    res.json({ success: true, data: result.sale, message: "Sale refunded and stock returned" });
  } catch (error) { next(error); }
});
