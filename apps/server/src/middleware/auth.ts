import { NextFunction, Request, Response } from "express";
import { SignedIn, readSession } from "../lib/sessions.js";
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

export async function authRequired(req: Request, res: Response, next: NextFunction) {
  const token = readToken(req);

  if (!token) {
    return res.status(401).json({ message: "Authorization token topilmadi." });
  }

  let session: SignedIn | null;
  try {
    session = await readSession(token);
  } catch {
    // Not 401: the app would sign the user out because the database blinked.
    return res.status(500).json({ message: "Server xatosi." });
  }
  if (!session) {
    return res.status(401).json({ message: "Token noto'g'ri yoki eskirgan." });
  }

  req.user = { id: session.userId, email: session.email, sessionId: session.sessionId };
  return next();
}

// Monitor dashboard va uning API'lari uchun: token to'g'ri bo'lishi va
// foydalanuvchi admin bo'lishi shart.
export async function adminRequired(req: Request, res: Response, next: NextFunction) {
  const token = readToken(req);

  if (!token) {
    return res.status(401).json({ message: "Authorization token topilmadi." });
  }

  try {
    const session = await readSession(token);
    if (!session) {
      return res.status(401).json({ message: "Token noto'g'ri yoki eskirgan." });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, email: true, isAdmin: true }
    });

    if (!user) {
      return res.status(401).json({ message: "Foydalanuvchi topilmadi." });
    }
    if (!user.isAdmin) {
      return res.status(403).json({ message: "Faqat administrator uchun." });
    }

    req.user = { id: user.id, email: user.email, sessionId: session.sessionId };
    return next();
  } catch {
    return res.status(500).json({ message: "Server xatosi." });
  }
}
