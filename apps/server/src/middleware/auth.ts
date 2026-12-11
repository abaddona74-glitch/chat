import { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";

function readToken(req: Request): string | null {
  const authorization = req.headers.authorization;
  if (authorization && authorization.startsWith("Bearer ")) {
    return authorization.split(" ")[1];
  }
  if (typeof req.query.token === "string" && req.query.token) {
    return req.query.token;
  }
  return null;
}

export function authRequired(req: Request, res: Response, next: NextFunction) {
  const token = readToken(req);

  if (!token) {
    return res.status(401).json({ message: "Authorization token topilmadi." });
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.userId, email: payload.email };
    next();
  } catch {
    return res.status(401).json({ message: "Token noto'g'ri yoki eskirgan." });
  }
}

// Monitor dashboard va uning API'lari uchun: token to'g'ri bo'lishi va
// foydalanuvchi admin bo'lishi shart.
export async function adminRequired(req: Request, res: Response, next: NextFunction) {
  const token = readToken(req);

  if (!token) {
    return res.status(401).json({ message: "Authorization token topilmadi." });
  }

  let payload: { userId: string; email: string };
  try {
    payload = verifyAccessToken(token);
  } catch {
    return res.status(401).json({ message: "Token noto'g'ri yoki eskirgan." });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, isAdmin: true }
    });

    if (!user) {
      return res.status(401).json({ message: "Foydalanuvchi topilmadi." });
    }
    if (!user.isAdmin) {
      return res.status(403).json({ message: "Faqat administrator uchun." });
    }

    req.user = { id: user.id, email: user.email };
    return next();
  } catch {
    return res.status(500).json({ message: "Server xatosi." });
  }
}
