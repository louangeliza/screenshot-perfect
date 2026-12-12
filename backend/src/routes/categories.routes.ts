import { Router } from "express";
import { z } from "zod";
import { Role } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRoles, requireStore } from "../middleware/auth.middleware";

export const categoriesRouter = Router();

categoriesRouter.use(requireAuth, requireStore);

const categoryInput = z.object({
  name: z.string().trim().min(1).max(100),
});
const updateCategoryInput = categoryInput.partial();

categoriesRouter.get("/", async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { storeId: req.storeId! },
      orderBy: { name: "asc" },
      include: { _count: { select: { products: true } } },
    });
    res.json({ success: true, data: categories });
  } catch (error) {
    next(error);
  }
});

categoriesRouter.get("/:id", async (req, res, next) => {
  try {
    const category = await prisma.category.findUnique({
      where: { id: req.params.id, storeId: req.storeId! },
      include: { _count: { select: { products: true } } },
    });
    if (!category) {
      res.status(404).json({ success: false, message: "Category not found" });
      return;
    }
    res.json({ success: true, data: category });
  } catch (error) {
    next(error);
  }
});

categoriesRouter.post("/", requireRoles(Role.ADMINISTRATOR, Role.MANAGER, Role.INVENTORY_STAFF), async (req, res, next) => {
  try {
    const parsed = categoryInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid category data", errors: parsed.error.flatten() });
      return;
    }
    const category = await prisma.category.create({ data: { ...parsed.data, storeId: req.storeId! } });
    res.status(201).json({ success: true, data: { ...category, _count: { products: 0 } } });
  } catch (error) {
    next(error);
  }
});

categoriesRouter.patch("/:id", requireRoles(Role.ADMINISTRATOR, Role.MANAGER, Role.INVENTORY_STAFF), async (req, res, next) => {
  try {
    const parsed = updateCategoryInput.safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      res.status(400).json({ success: false, message: "Provide a valid category name to update", ...(parsed.success ? {} : { errors: parsed.error.flatten() }) });
      return;
    }
    const existing = await prisma.category.findUnique({ where: { id: req.params.id, storeId: req.storeId! } });
    if (!existing) {
      res.status(404).json({ success: false, message: "Category not found" });
      return;
    }
    const category = await prisma.category.update({
      where: { id: req.params.id, storeId: req.storeId! },
      data: parsed.data,
      include: { _count: { select: { products: true } } },
    });
    res.json({ success: true, data: category });
  } catch (error) {
    next(error);
  }
});

categoriesRouter.delete("/:id", requireRoles(Role.ADMINISTRATOR, Role.MANAGER), async (req, res, next) => {
  try {
    const category = await prisma.category.findUnique({
      where: { id: req.params.id, storeId: req.storeId! },
      include: { _count: { select: { products: true } } },
    });
    if (!category) {
      res.status(404).json({ success: false, message: "Category not found" });
      return;
    }
    if (category._count.products > 0) {
      res.status(409).json({
        success: false,
        message: "Cannot delete a category that has products. Move or remove those products first.",
        data: { productCount: category._count.products },
      });
      return;
    }
    await prisma.category.delete({ where: { id: req.params.id, storeId: req.storeId! } });
    res.json({ success: true, message: "Category deleted" });
  } catch (error) {
    next(error);
  }
});
