import { MovementType, Prisma, PurchaseStatus, Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRoles, requireStore } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

export const purchasesRouter = Router();
purchasesRouter.use(requireAuth, requireStore);

const purchaseInput = z.object({
  supplierId: z.string().min(1),
  notes: z.string().trim().max(2000).optional().nullable(),
  items: z.array(z.object({
    productId: z.string().min(1),
    quantity: z.coerce.number().int().positive(),
    unitCost: z.coerce.number().nonnegative(),
  })).min(1),
}).refine((value) => new Set(value.items.map((item) => item.productId)).size === value.items.length, {
  message: "Each product can only appear once in a purchase",
  path: ["items"],
});

const receiveInput = z.object({
  items: z.array(z.object({
    itemId: z.string().min(1),
    quantity: z.coerce.number().int().positive(),
  })).min(1),
}).refine((value) => new Set(value.items.map((item) => item.itemId)).size === value.items.length, {
  message: "Each purchase item can only appear once per receipt",
  path: ["items"],
});

function makeReference() {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `PO-${stamp}-${suffix}`;
}

const purchaseInclude = {
  supplier: true,
  createdBy: { select: { id: true, name: true, email: true } },
  items: { include: { product: { select: { id: true, name: true, sku: true, unit: true } } } },
} satisfies Prisma.PurchaseInclude;

purchasesRouter.get("/", async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
    if (status && !Object.values(PurchaseStatus).includes(status as PurchaseStatus)) {
      res.status(400).json({ success: false, message: "Invalid purchase status" });
      return;
    }
    const where: Prisma.PurchaseWhereInput = { storeId: req.storeId!, ...(status ? { status: status as PurchaseStatus } : {}) };
    const [items, total] = await prisma.$transaction([
      prisma.purchase.findMany({
        where, include: purchaseInclude, orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit, take: limit,
      }),
      prisma.purchase.count({ where }),
    ]);
    res.json({ success: true, data: items, pagination: { page, limit, total } });
  } catch (error) { next(error); }
});

purchasesRouter.get("/:id", async (req, res, next) => {
  try {
    const purchase = await prisma.purchase.findUnique({
      where: { id: req.params.id, storeId: req.storeId! }, include: purchaseInclude,
    });
    if (!purchase) {
      res.status(404).json({ success: false, message: "Purchase not found" });
      return;
    }
    res.json({ success: true, data: purchase });
  } catch (error) { next(error); }
});

purchasesRouter.post("/", requireRoles(Role.ADMINISTRATOR, Role.MANAGER, Role.INVENTORY_STAFF), async (req, res, next) => {
  try {
    const parsed = purchaseInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid purchase data", errors: parsed.error.flatten() });
      return;
    }
    const { supplierId, notes, items } = parsed.data;
    const [supplier, products] = await Promise.all([
      prisma.supplier.findFirst({ where: { id: supplierId, storeId: req.storeId! } }),
      prisma.product.findMany({
        where: { id: { in: items.map((item) => item.productId) }, storeId: req.storeId!, archived: false },
        select: { id: true },
      }),
    ]);
    if (!supplier) {
      res.status(400).json({ success: false, message: "Supplier not found" });
      return;
    }
    if (products.length !== items.length) {
      res.status(400).json({ success: false, message: "One or more products were not found or are archived" });
      return;
    }
    const total = items.reduce(
      (sum, item) => sum.plus(new Prisma.Decimal(item.unitCost).mul(item.quantity)),
      new Prisma.Decimal(0),
    );
    const purchase = await prisma.purchase.create({
      data: {
        storeId: req.storeId!, reference: makeReference(), supplierId, notes, status: PurchaseStatus.PENDING,
        total, createdById: req.authUser!.id,
        items: { create: items.map((item) => ({
          productId: item.productId, quantity: item.quantity,
          unitCost: new Prisma.Decimal(item.unitCost),
        })) },
      },
      include: purchaseInclude,
    });
    res.status(201).json({ success: true, data: purchase });
  } catch (error) { next(error); }
});

purchasesRouter.post("/:id/receive", requireRoles(Role.ADMINISTRATOR, Role.MANAGER, Role.INVENTORY_STAFF), async (req, res, next) => {
  try {
    const parsed = receiveInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid receipt data", errors: parsed.error.flatten() });
      return;
    }
    const result = await prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({
        where: { id: req.params.id, storeId: req.storeId! }, include: { items: true },
      });
      if (!purchase) return { error: "NOT_FOUND" as const };
      if (purchase.status === PurchaseStatus.RECEIVED || purchase.status === PurchaseStatus.CANCELLED) {
        return { error: "CLOSED" as const };
      }
      const purchaseItems = new Map(purchase.items.map((item) => [item.id, item]));
      for (const receipt of parsed.data.items) {
        const item = purchaseItems.get(receipt.itemId);
        if (!item) return { error: "INVALID_ITEM" as const };
        if (item.receivedQty + receipt.quantity > item.quantity) {
          return { error: "OVER_RECEIVE" as const };
        }
      }
      for (const receipt of parsed.data.items) {
        const item = purchaseItems.get(receipt.itemId)!;
        await tx.purchaseItem.update({
          where: { id: item.id }, data: { receivedQty: { increment: receipt.quantity } },
        });
        await tx.product.update({
          where: { id: item.productId, storeId: req.storeId! },
          data: { stock: { increment: receipt.quantity }, cost: item.unitCost },
        });
        await tx.stockMovement.create({
          data: {
            storeId: req.storeId!, productId: item.productId, userId: req.authUser!.id,
            type: MovementType.PURCHASE_RECEIVED, quantity: receipt.quantity,
            note: `Received against purchase ${purchase.reference}`,
          },
        });
      }
      const updatedItems = await tx.purchaseItem.findMany({ where: { purchaseId: purchase.id } });
      const allReceived = updatedItems.every((item) => item.receivedQty === item.quantity);
      const updatedPurchase = await tx.purchase.update({
        where: { id: purchase.id },
        data: {
          status: allReceived ? PurchaseStatus.RECEIVED : PurchaseStatus.PARTIALLY_RECEIVED,
          receivedAt: allReceived ? new Date() : null,
        },
        include: purchaseInclude,
      });
      return { purchase: updatedPurchase };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("error" in result && result.error) {
      const errors = {
        NOT_FOUND: { status: 404, message: "Purchase not found" },
        CLOSED: { status: 409, message: "This purchase can no longer receive stock" },
        INVALID_ITEM: { status: 400, message: "A purchase item does not belong to this purchase" },
        OVER_RECEIVE: { status: 409, message: "Received quantity cannot exceed the ordered quantity" },
      };
      const failure = errors[result.error];
      res.status(failure.status).json({ success: false, message: failure.message });
      return;
    }
    res.json({ success: true, data: result.purchase, message: "Stock receipt recorded" });
  } catch (error) { next(error); }
});
