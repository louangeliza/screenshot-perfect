import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import { env } from "../config/env";
import type { Role } from "@prisma/client";

export type AuthUser = { id: string; email: string; role: Role };

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
      storeId?: string;
    }
  }
}

type AccessTokenPayload = { sub: string };

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload & AccessTokenPayload;
    if (!payload.sub) {
      res.status(401).json({ success: false, message: "Invalid or expired token" });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, active: true },
    });

    if (!user || !user.active) {
      res.status(401).json({ success: false, message: "Account is unavailable" });
      return;
    }

    req.authUser = { id: user.id, email: user.email, role: user.role };
    next();
  } catch {
    res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
}

export function requireRoles(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({ success: false, message: "You do not have permission to perform this action" });
      return;
    }
    next();
  };
}


/**
 * Resolves the active workspace from X-Store-Id and verifies membership.
 * When no header is supplied, the user's first active membership is selected
 * to keep existing clients working until the workspace selector is deployed.
 */
export async function requireStore(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.authUser) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }
    const requestedStoreId = req.header("X-Store-Id");
    const membership = await prisma.storeMembership.findFirst({
      where: {
        userId: req.authUser.id,
        active: true,
        ...(requestedStoreId ? { storeId: requestedStoreId } : {}),
      },
      orderBy: { createdAt: "asc" },
      select: { storeId: true, role: true },
    });
    if (!membership) {
      res.status(403).json({ success: false, message: "You do not have access to this store" });
      return;
    }
    req.storeId = membership.storeId;
    req.authUser.role = membership.role;
    next();
  } catch (error) {
    next(error);
  }
}
