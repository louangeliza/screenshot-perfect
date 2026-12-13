import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { Role } from "@prisma/client";
import { z } from "zod";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRoles, requireStore } from "../middleware/auth.middleware";

export const authRouter = Router();

const emailSchema = z.string().trim().email().transform((value) => value.toLowerCase());
const bootstrapSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: z.string().min(12).max(128),
});
const createUserSchema = bootstrapSchema.extend({ role: z.nativeEnum(Role) });

function createAccessToken(user: { id: string; email: string; role: Role }) {
  return jwt.sign(
    { email: user.email, role: user.role },
    env.JWT_SECRET,
    { subject: user.id, expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"] },
  );
}

function publicUser(user: { id: string; name: string; email: string; role: Role; active: boolean; createdAt: Date }) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, active: user.active, createdAt: user.createdAt };
}

authRouter.post("/bootstrap", async (req, res, next) => {
  try {
    const parsed = bootstrapSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid admin details", errors: parsed.error.flatten() });
      return;
    }
    if (await prisma.user.count() > 0) {
      res.status(403).json({ success: false, message: "Initial admin setup has already been completed" });
      return;
    }

    const { name, email, password } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        name, email, passwordHash, role: Role.ADMINISTRATOR,
        memberships: { create: { storeId: "legacy-store", role: Role.ADMINISTRATOR } },
      },
    });
    res.status(201).json({
      success: true,
      message: "Administrator account created",
      data: { user: publicUser(user), token: createAccessToken(user) },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const parsed = z.object({ email: emailSchema, password: z.string().min(1).max(128) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "A valid email and password are required" });
      return;
    }
    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    const matches = user ? await bcrypt.compare(parsed.data.password, user.passwordHash) : false;
    if (!user || !matches || !user.active) {
      res.status(401).json({ success: false, message: "Invalid email or password" });
      return;
    }
    res.json({ success: true, message: "Login successful", data: { user: publicUser(user), token: createAccessToken(user) } });
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.authUser!.id } });
    if (!user || !user.active) {
      res.status(401).json({ success: false, message: "Account is unavailable" });
      return;
    }
    res.json({ success: true, data: publicUser(user) });
  } catch (error) {
    next(error);
  }
});


authRouter.get("/users", requireAuth, requireStore, requireRoles(Role.ADMINISTRATOR), async (req, res, next) => {
  try {
    const memberships = await prisma.storeMembership.findMany({
      where: { storeId: req.storeId! },
      include: { user: { select: { id: true, name: true, email: true, active: true, createdAt: true } } },
      orderBy: [{ createdAt: "desc" }],
    });
    const users = memberships.map(({ user, role, active }) => ({
      ...user, role, active: active && user.active,
    }));
    res.json({ success: true, data: users });
  } catch (error) {
    next(error);
  }
});

authRouter.patch("/users/:id", requireAuth, requireStore, requireRoles(Role.ADMINISTRATOR), async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(100).optional(),
      email: emailSchema.optional(),
      role: z.nativeEnum(Role).optional(),
      active: z.boolean().optional(),
      password: z.string().min(12).max(128).optional(),
    }).refine((value) => Object.keys(value).length > 0, "At least one field is required").safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid user details", errors: parsed.error.flatten() });
      return;
    }

    const membership = await prisma.storeMembership.findUnique({ where: { storeId_userId: { storeId: req.storeId!, userId: String(req.params.id) } }, include: { user: true } });
    const existing = membership?.user;
    if (!existing) {
      res.status(404).json({ success: false, message: "Employee not found" });
      return;
    }

    const nextRole = parsed.data.role ?? membership!.role;
    const nextActive = parsed.data.active ?? membership!.active;
    if (existing.id === req.authUser!.id && (!nextActive || nextRole !== Role.ADMINISTRATOR)) {
      res.status(400).json({ success: false, message: "You cannot deactivate or remove administrator access from your own account" });
      return;
    }

    if (membership!.role === Role.ADMINISTRATOR && membership!.active && (!nextActive || nextRole !== Role.ADMINISTRATOR)) {
      const activeAdmins = await prisma.storeMembership.count({ where: { storeId: req.storeId!, role: Role.ADMINISTRATOR, active: true, user: { active: true } } });
      if (activeAdmins <= 1) {
        res.status(400).json({ success: false, message: "At least one active administrator account must remain" });
        return;
      }
    }

    const data: { name?: string; email?: string; role?: Role; active?: boolean; passwordHash?: string } = {
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
      active: parsed.data.active,
    };
    if (parsed.data.password) data.passwordHash = await bcrypt.hash(parsed.data.password, 12);

    const user = await prisma.user.update({ where: { id: existing.id }, data: {
      name: data.name, email: data.email, active: parsed.data.active === true ? true : undefined, passwordHash: data.passwordHash,
    } });
    const updatedMembership = await prisma.storeMembership.update({
      where: { storeId_userId: { storeId: req.storeId!, userId: existing.id } },
      data: { role: nextRole, active: nextActive },
    });
    res.json({ success: true, message: "Employee updated", data: { ...publicUser(user), role: updatedMembership.role, active: user.active && updatedMembership.active } });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/users", requireAuth, requireStore, requireRoles(Role.ADMINISTRATOR), async (req, res, next) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid user details", errors: parsed.error.flatten() });
      return;
    }
    const { name, email, password, role } = parsed.data;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (!existing.active) {
        res.status(409).json({ success: false, message: "This account is inactive. Reactivate the account before adding it to another store." });
        return;
      }
      const existingMembership = await prisma.storeMembership.findUnique({
        where: { storeId_userId: { storeId: req.storeId!, userId: existing.id } },
      });
      if (existingMembership) {
        res.status(409).json({ success: false, message: "This employee already belongs to this store." });
        return;
      }
      const membership = await prisma.storeMembership.create({
        data: { storeId: req.storeId!, userId: existing.id, role, active: true },
      });
      res.status(201).json({
        success: true,
        message: "Existing account added to this store. They can use their current password.",
        data: { ...publicUser(existing), role: membership.role, active: membership.active },
      });
      return;
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        name, email, passwordHash, role,
        memberships: { create: { storeId: req.storeId!, role, active: true } },
      },
    });
    res.status(201).json({ success: true, data: publicUser(user) });
  } catch (error) {
    next(error);
  }
});
