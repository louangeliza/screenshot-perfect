import { Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRoles, requireStore } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

export const suppliersRouter = Router();
suppliersRouter.use(requireAuth, requireStore);

const supplierInput = z.object({
  name: z.string().trim().min(1).max(150),
  contact: z.string().trim().max(150).optional().nullable(),
  email: z.string().trim().email().optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});
const updateSupplierInput = supplierInput.partial();

suppliersRouter.get("/", async (req, res, next) => {
  try {
    const search = String(req.query.search ?? "").trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const where = { storeId: req.storeId!, ...(search ? {
      OR: [
        { name: { contains: search, mode: "insensitive" as const } },
        { contact: { contains: search, mode: "insensitive" as const } },
        { email: { contains: search, mode: "insensitive" as const } },
        { phone: { contains: search, mode: "insensitive" as const } },
      ],
    } : {}) };
    const [items, total] = await prisma.$transaction([
      prisma.supplier.findMany({
        where, include: { _count: { select: { purchases: true } } },
        orderBy: [{ createdAt: "desc" }, { name: "asc" }], skip: (page - 1) * limit, take: limit,
      }),
      prisma.supplier.count({ where }),
    ]);
    res.json({ success: true, data: items, pagination: { page, limit, total } });
  } catch (error) { next(error); }
});

suppliersRouter.get("/:id", async (req, res, next) => {
  try {
    const supplier = await prisma.supplier.findUnique({
      where: { id: req.params.id, storeId: req.storeId! },
      include: { _count: { select: { purchases: true } } },
    });
    if (!supplier) {
      res.status(404).json({ success: false, message: "Supplier not found" });
      return;
    }
    res.json({ success: true, data: supplier });
  } catch (error) { next(error); }
});

suppliersRouter.post("/", requireRoles(Role.ADMINISTRATOR, Role.MANAGER, Role.INVENTORY_STAFF), async (req, res, next) => {
  try {
    const parsed = supplierInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid supplier data", errors: parsed.error.flatten() });
      return;
    }
    const supplier = await prisma.supplier.create({ data: { ...parsed.data, storeId: req.storeId! } });
    res.status(201).json({ success: true, data: supplier });
  } catch (error) { next(error); }
});

suppliersRouter.patch("/:id", requireRoles(Role.ADMINISTRATOR, Role.MANAGER, Role.INVENTORY_STAFF), async (req, res, next) => {
  try {
    const parsed = updateSupplierInput.safeParse(req.body);
    if (!parsed.success || Object.keys(req.body ?? {}).length === 0) {
      res.status(400).json({ success: false, message: "Invalid supplier data", errors: parsed.success ? undefined : parsed.error.flatten() });
      return;
    }
    const existing = await prisma.supplier.findUnique({ where: { id: req.params.id, storeId: req.storeId! } });
    if (!existing) {
      res.status(404).json({ success: false, message: "Supplier not found" });
      return;
    }
    const supplier = await prisma.supplier.update({ where: { id: req.params.id, storeId: req.storeId! }, data: parsed.data });
    res.json({ success: true, data: supplier });
  } catch (error) { next(error); }
});

suppliersRouter.delete("/:id", requireRoles(Role.ADMINISTRATOR, Role.MANAGER), async (req, res, next) => {
  try {
    const supplier = await prisma.supplier.findUnique({
      where: { id: req.params.id, storeId: req.storeId! },
      include: { _count: { select: { purchases: true } } },
    });
    if (!supplier) {
      res.status(404).json({ success: false, message: "Supplier not found" });
      return;
    }
    if (supplier._count.purchases > 0) {
      res.status(409).json({
        success: false,
        message: "Supplier has purchase records and cannot be deleted",
        purchaseCount: supplier._count.purchases,
      });
      return;
    }
    await prisma.supplier.delete({ where: { id: req.params.id, storeId: req.storeId! } });
    res.json({ success: true, message: "Supplier deleted" });
  } catch (error) { next(error); }
});
