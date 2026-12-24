import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { jwtSecret } from "../config/auth.js";

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }

  try {
    const decoded = jwt.verify(header.slice(7), jwtSecret);
    if (
      typeof decoded !== "object" ||
      !Number.isInteger(decoded.userId) ||
      typeof decoded.email !== "string"
    ) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid authentication token" });
    }

    res.locals.userId = decoded.userId;
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }

  next();
}
