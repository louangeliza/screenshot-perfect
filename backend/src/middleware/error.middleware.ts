import type { ErrorRequestHandler } from "express";
import { Prisma } from "@prisma/client";

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      res.status(409).json({ success: false, message: "A record with this value already exists" });
      return;
    }
    if (error.code === "P2003") {
      res.status(400).json({ success: false, message: "This record is referenced by another record" });
      return;
    }
    if (error.code === "P2025") {
      res.status(404).json({ success: false, message: "Record not found" });
      return;
    }
  }

  console.error(error);
  res.status(500).json({ success: false, message: "Internal server error" });
};
