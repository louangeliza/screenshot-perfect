import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { Role } from "@prisma/client";
import { z } from "zod";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRoles } from "../middleware/auth.middleware";

export const authRouter = Router();

const credentialsSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(128),
});

const bootstrapSchema = credentialsSchema.extend({
  name: z.string().trim().min(2).max(100),
});

const createUserSchema = bootstrapSchema.extend({
  role: z.nativeEnum(Role),
});

function createAccessToken(user: { id: string; email: string; role: Role }) {
  return jwt.sign(
    { email: user.email, role: user.role },
    env.JWT_SECRET,
    { subject: user.id, expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"] },
  );
}

function publicUser(user: { id: string; name: string; email: string; role: Role; active: boolean; createdAt: Date }) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
  };
}

// This endpoint only works while the database has no users.
authRouter.post("/bootstrap", async (req, res, next) => {
  try {
    const parsed = bootstrapSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid admin details", errors: parsed.error.flatten() });
      return;
    }

    const existingUsers = await prisma.user.count();
    if (existingUsers > 0) {
      res.status(403).json({ success: false, message: "Initial admin setup has already been completed" });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
        role: Role.ADMINISTRATOR,
      },
    });

    const safeUser = publicUser(user);
    res.status(201).json({
      success: true,
      message: "Administrator account created",
      data: { user: safeUser, token: createAccessToken(user) },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const parsed = z.object({
      email: z.string().trim().email().transform((value) => value.toLowerCase()),
      password: z.string().min(1).max(128),
    }).safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ success: false, message: "A valid email and password are required" });
      return;
    }

    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    const passwordMatches = user
      ? await bcrypt.compare(parsed.data.password, user.passwordHash)
      : false;

    if (!user || !passwordMatches || !user.active) {
      res.status(401).json({ success: false, message: "Invalid email or password" });
      return;
    }

    res.json({
      success: true,
      message: "Login successful",
      data: { user: publicUser(user), token: createAccessToken(user) },
    });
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

// Staff accounts can only be created by an administrator.
authRouter.post("/users", requireAuth, requireRoles(Role.ADMINISTRATOR), async (req, res, next) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid user details", errors: parsed.error.flatten() });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
        role: parsed.data.role,
      },
    });

    res.status(201).json({ success: true, data: publicUser(user) });
  } catch (error) {
    next(error);
  }
});
