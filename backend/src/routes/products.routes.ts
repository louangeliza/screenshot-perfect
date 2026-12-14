import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { Role } from "@prisma/client";
import { requireAuth, requireRoles, requireStore } from "../middleware/auth.middleware";

export const productsRouter = Router();

productsRouter.use(requireAuth, requireStore);

const productInput = z.object({
  name: z.string().trim().min(1),
  sku: z.string().trim().min(1),
  barcode: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
  cost: z.coerce.number().nonnegative(),
  price: z.coerce.number().nonnegative(),
  stock: z.coerce.number().int().nonnegative().default(0),
  minimum: z.coerce.number().int().nonnegative().default(0),
  unit: z.string().trim().min(1).default("piece"),
  expiry: z.coerce.date().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  image: z.string().trim().optional().nullable(),
});

const updateProductInput = productInput.partial();

productsRouter.get("/", async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = String(req.query.search ?? "").trim();
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : undefined;
    const archived = req.query.archived === "true";
    const where = {
      storeId: req.storeId!,
      archived,
      ...(categoryId ? { categoryId } : {}),
      ...(search ? {
        OR: [
          { name: { contains: search, mode: "insensitive" as const } },
          { sku: { contains: search, mode: "insensitive" as const } },
          { barcode: { contains: search, mode: "insensitive" as const } },
        ],
      } : {}),
    };

    if (req.query.lowStock === "true" && !archived) {
      const matching = await prisma.product.findMany({
        where, include: { category: true }, orderBy: [{ createdAt: "desc" }, { name: "asc" }],
      });
      const lowStockItems = matching.filter((item) => item.stock <= item.minimum);
      const start = (page - 1) * limit;
      res.json({
        success: true,
        data: lowStockItems.slice(start, start + limit),
        pagination: { page, limit, total: lowStockItems.length },
      });
      return;
    }

    const [items, total] = await prisma.$transaction([
      prisma.product.findMany({
        where, include: { category: true }, orderBy: [{ createdAt: "desc" }, { name: "asc" }],
        skip: (page - 1) * limit, take: limit,
      }),
      prisma.product.count({ where }),
    ]);
    res.json({ success: true, data: items, pagination: { page, limit, total } });
  } catch (error) {
    next(error);
  }
});

productsRouter.get("/:id", async (req, res, next) => {
  try {
    const product = await prisma.product.findFirst({
      where: { id: req.params.id, storeId: req.storeId!, archived: false },
      include: { category: true },
    });
    if (!product) {
      res.status(404).json({ success: false, message: "Product not found" });
      return;
    }
    res.json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
});

productsRouter.post("/", requireRoles(Role.ADMINISTRATOR, Role.MANAGER, Role.INVENTORY_STAFF), async (req, res, next) => {
  try {
    const parsed = productInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid product data", errors: parsed.error.flatten() });
      return;
    }
    if (parsed.data.categoryId) {
      const category = await prisma.category.findFirst({ where: { id: parsed.data.categoryId, storeId: req.storeId! } });
      if (!category) {
        res.status(400).json({ success: false, message: "Category not found in this store" });
        return;
      }
    }
    const product = await prisma.product.create({ data: { ...parsed.data, storeId: req.storeId! }, include: { category: true } });
    res.status(201).json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
});

productsRouter.patch("/:id", requireRoles(Role.ADMINISTRATOR, Role.MANAGER, Role.INVENTORY_STAFF), async (req, res, next) => {
  try {
    const parsed = updateProductInput.safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      res.status(400).json({ success: false, message: "Provide valid product fields to update", ...(parsed.success ? {} : { errors: parsed.error.flatten() }) });
      return;
    }
    if (parsed.data.categoryId) {
      const category = await prisma.category.findFirst({ where: { id: parsed.data.categoryId, storeId: req.storeId! } });
      if (!category) {
        res.status(400).json({ success: false, message: "Category not found in this store" });
        return;
      }
    }
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, storeId: req.storeId!, archived: false },
    });
    if (!existing) {
      res.status(404).json({ success: false, message: "Product not found" });
      return;
    }
    const product = await prisma.product.update({
      where: { id: req.params.id, storeId: req.storeId! }, data: parsed.data, include: { category: true },
    });
    res.json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
});

productsRouter.delete("/:id", requireRoles(Role.ADMINISTRATOR, Role.MANAGER), async (req, res, next) => {
  try {
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, storeId: req.storeId!, archived: false },
    });
    if (!existing) {
      res.status(404).json({ success: false, message: "Product not found" });
      return;
    }
    const product = await prisma.product.update({
      where: { id: req.params.id, storeId: req.storeId! }, data: { archived: true },
    });
    res.json({ success: true, data: product, message: "Product archived" });
  } catch (error) {
    next(error);
  }
});
