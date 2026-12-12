import { MovementType, Prisma, Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRoles, requireStore } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

export const inventoryRouter = Router();
inventoryRouter.use(requireAuth, requireStore);

const movementInput = z.object({
  productId: z.string().min(1),
  type: z.enum(["ADJUSTMENT", "DAMAGED_STOCK", "EXPIRED_STOCK"]),
  quantity: z.coerce.number().int().refine((value) => value !== 0, "Quantity cannot be zero"),
  note: z.string().trim().min(1).max(500),
}).superRefine((value, ctx) => {
  if (value.type !== "ADJUSTMENT" && value.quantity > 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Damaged and expired stock quantities must be negative", path: ["quantity"] });
  }
});

inventoryRouter.get("/movements", async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const type = req.query.type ? String(req.query.type).toUpperCase() : undefined;
    if (type && !Object.values(MovementType).includes(type as MovementType)) {
      res.status(400).json({ success: false, message: "Invalid movement type" });
      return;
    }
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    const rows = await prisma.stockMovement.findMany({
      where: { storeId: req.storeId!, ...(type ? { type: type as MovementType } : {}), ...(productId ? { productId } : {}) },
      include: { product: { select: { id: true, name: true, stock: true } }, user: { select: { name: true } } },
      orderBy: { createdAt: "desc" }, take: limit,
    });

    const running = new Map<string, number>();
    const data = rows.map((row) => {
      const after = running.get(row.productId) ?? row.product.stock;
      const before = after - row.quantity;
      running.set(row.productId, before);
      return {
        id: row.id, date: row.createdAt, productId: row.productId,
        product: row.product.name, type: row.type, quantity: row.quantity,
        before, after, note: row.note ?? "", user: row.user?.name ?? "System",
      };
    });
    res.json({ success: true, data });
  } catch (error) { next(error); }
});

inventoryRouter.post("/movements", requireRoles(Role.ADMINISTRATOR, Role.MANAGER, Role.INVENTORY_STAFF), async (req, res, next) => {
  try {
    const parsed = movementInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid stock movement", errors: parsed.error.flatten() });
      return;
    }
    const { productId, type, quantity, note } = parsed.data;
    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({ where: { id: productId, storeId: req.storeId!, archived: false } });
      if (!product) return { error: "NOT_FOUND" as const };
      const updated = await tx.product.updateMany({
        where: { id: productId, storeId: req.storeId!, archived: false, ...(quantity < 0 ? { stock: { gte: Math.abs(quantity) } } : {}) },
        data: { stock: { increment: quantity } },
      });
      if (updated.count !== 1) return { error: "INSUFFICIENT" as const };
      const movement = await tx.stockMovement.create({
        data: { storeId: req.storeId!, productId, userId: req.authUser!.id, type: type as MovementType, quantity, note },
        include: { product: { select: { id: true, name: true, stock: true } }, user: { select: { name: true } } },
      });
      return { movement, before: product.stock, after: product.stock + quantity };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("error" in result) {
      const failure = result.error === "NOT_FOUND"
        ? { status: 404, message: "Product not found" }
        : { status: 409, message: "Stock cannot fall below zero" };
      res.status(failure.status).json({ success: false, message: failure.message });
      return;
    }
    res.status(201).json({
      success: true,
      data: {
        id: result.movement.id, date: result.movement.createdAt,
        productId: result.movement.productId, product: result.movement.product.name,
        type: result.movement.type, quantity: result.movement.quantity,
        before: result.before, after: result.after, note: result.movement.note ?? "",
        user: result.movement.user?.name ?? "System",
      },
      message: "Stock movement recorded",
    });
  } catch (error) { next(error); }
});
