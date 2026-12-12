import { Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

export const storesRouter = Router();
storesRouter.use(requireAuth);

storesRouter.get("/", async (req, res, next) => {
  try {
    const memberships = await prisma.storeMembership.findMany({
      where: { userId: req.authUser!.id, active: true, store: { memberships: { some: { userId: req.authUser!.id, active: true } } } },
      include: { store: { select: { id: true, name: true, slug: true, createdAt: true } } },
      orderBy: { createdAt: "asc" },
    });
    res.json({
      success: true,
      data: memberships.map(({ store, role }) => ({ ...store, role })),
    });
  } catch (error) {
    next(error);
  }
});

storesRouter.post("/", async (req, res, next) => {
  try {
    const parsed = z.object({ name: z.string().trim().min(2).max(150) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Enter a store name between 2 and 150 characters" });
      return;
    }

    const name = parsed.data.name;
    const baseSlug = name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 45) || "store";
    const slug = `${baseSlug}-${crypto.randomUUID().slice(0, 8)}`;

    const store = await prisma.$transaction(async (tx) => {
      const created = await tx.store.create({
        data: {
          name,
          slug,
          memberships: {
            create: { userId: req.authUser!.id, role: Role.ADMINISTRATOR, active: true },
          },
          settings: { create: { name } },
        },
        select: { id: true, name: true, slug: true, createdAt: true },
      });
      return created;
    });

    res.status(201).json({
      success: true,
      message: "Store created. You are its Administrator.",
      data: { ...store, role: Role.ADMINISTRATOR },
    });
  } catch (error) {
    next(error);
  }
});
