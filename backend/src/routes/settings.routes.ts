import { Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRoles, requireStore } from "../middleware/auth.middleware";
import { prisma } from "../lib/prisma";

export const settingsRouter = Router();
settingsRouter.use(requireAuth, requireStore);

const settingsSchema = z.object({
  name: z.string().trim().min(1).max(150),
  address: z.string().trim().max(300).nullable(),
  phone: z.string().trim().max(40).nullable(),
  currency: z.string().trim().min(3).max(3).regex(/^[A-Z]{3}$/),
  taxRate: z.number().min(0).max(100),
  receiptFooter: z.string().max(1000),
  showTax: z.boolean(),
  expiryDays: z.number().int().min(1).max(365),
});

function serialize(settings: {
  name: string; address: string | null; phone: string | null; currency: string;
  taxRate: { toNumber(): number }; receiptNote: string | null; showTax: boolean; expiryDays: number;
}) {
  return {
    name: settings.name, address: settings.address ?? "", phone: settings.phone ?? "",
    currency: settings.currency, taxRate: settings.taxRate.toNumber(),
    receiptFooter: settings.receiptNote ?? "", showTax: settings.showTax, expiryDays: settings.expiryDays,
  };
}

settingsRouter.get("/", async (req, res, next) => {
  try {
    const settings = await prisma.storeSettings.upsert({
      where: { storeId: req.storeId! },
      create: { storeId: req.storeId!, name: "My Supermarket" },
      update: {},
    });
    res.json({ success: true, data: serialize(settings) });
  } catch (error) { next(error); }
});

settingsRouter.put("/", requireRoles(Role.ADMINISTRATOR), async (req, res, next) => {
  try {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid store settings", errors: parsed.error.flatten() });
      return;
    }
    const input = parsed.data;
    const settings = await prisma.storeSettings.upsert({
      where: { storeId: req.storeId! },
      create: {
        storeId: req.storeId!, name: input.name, address: input.address || null, phone: input.phone || null,
        currency: input.currency, taxRate: input.taxRate, receiptNote: input.receiptFooter || null,
        showTax: input.showTax, expiryDays: input.expiryDays,
      },
      update: {
        name: input.name, address: input.address || null, phone: input.phone || null,
        currency: input.currency, taxRate: input.taxRate, receiptNote: input.receiptFooter || null,
        showTax: input.showTax, expiryDays: input.expiryDays,
      },
    });
    await prisma.store.update({ where: { id: req.storeId! }, data: { name: input.name } });
    res.json({ success: true, message: "Store settings saved", data: serialize(settings) });
  } catch (error) { next(error); }
});
