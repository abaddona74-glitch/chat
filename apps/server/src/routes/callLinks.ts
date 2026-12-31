import { randomBytes } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { Server } from "socket.io";
import { z } from "zod";
import { env } from "../config/env.js";
import { areBlocked } from "../lib/blocks.js";
import { callPage } from "../lib/callPage.js";
import { prisma } from "../lib/prisma.js";
import { whyCannotTelegram } from "../lib/telegram/bridge.js";
import { authRequired } from "../middleware/auth.js";

const VALID_MS = 24 * 60 * 60_000;
const TOKEN = /^[\w-]{22}$/;
const USED = "Bu linkdan boshqa odam foydalangan. Yangi link so'rang.";
const personSelect = { select: { id: true, displayName: true, username: true, email: true, avatarUrl: true } } as const;

const findLink = async (token: string) =>
  TOKEN.test(token)
    ? prisma.callLink.findFirst({ where: { id: token, expiresAt: { gt: new Date() } }, include: { owner: personSelect } })
    : null;

/** The link, or why this person can't use it. */
async function openLink(token: string, userId: string) {
  const link = await findLink(token);
  if (!link) return { status: 404, message: "Link eskirgan yoki noto'g'ri. Yangi link so'rang." };
  if (link.ownerId === userId) return { status: 400, message: "Bu o'zingizning linkingiz. Uni boshqa odam ochishi kerak." };
  if (link.guestId && link.guestId !== userId) return { status: 410, message: USED };
  if (await areBlocked(link.ownerId, userId)) return { status: 403, message: "Bu odamga qo'ng'iroq qilib bo'lmaydi." };
  return { link };
}

/** Links that let somebody outside the app call the one who sent them. */
export function createCallLinksRouter(io: Server) {
  const router = Router();
  router.use(authRequired);
  router.use(
    rateLimit({
      windowMs: 10 * 60_000,
      limit: 40,
      keyGenerator: (req) => req.user!.id,
      message: { message: "Juda ko'p urinish. Birozdan keyin qaytadan urinib ko'ring." }
    })
  );

  const newLinkSchema = z.object({ recipientId: z.string().min(1) });
  router.post("/", async (req, res) => {
    const ownerId = req.user!.id;
    const parsed = newLinkSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Noto'g'ri format." });
    const refusal = await whyCannotTelegram(ownerId, parsed.data.recipientId);
    if (refusal !== null) return res.status(400).json({ message: refusal ?? "Link faqat Telegram'dagi odamlarga yuboriladi." });

    await prisma.callLink.deleteMany({ where: { ownerId, expiresAt: { lt: new Date() } } });
    const { id } = await prisma.callLink.create({
      data: { id: randomBytes(16).toString("base64url"), ownerId, expiresAt: new Date(Date.now() + VALID_MS) }
    });
    return res.json({ url: new URL(`/call/${id}`, env.PUBLIC_BASE_URL).href });
  });

  router.get("/:token", async (req, res) => {
    const opened = await openLink(String(req.params.token), req.user!.id);
    if (!opened.link) return res.status(opened.status).json({ message: opened.message });
    return res.json({ owner: opened.link.owner });
  });

  router.post("/:token/join", async (req, res) => {
    const guestId = req.user!.id;
    const opened = await openLink(String(req.params.token), guestId);
    if (!opened.link) return res.status(opened.status).json({ message: opened.message });
    const { id, ownerId, owner } = opened.link;

    // Two people may press at the same moment; the link is only for one of them.
    const { count } = await prisma.callLink.updateMany({ where: { id, OR: [{ guestId: null }, { guestId }] }, data: { guestId } });
    if (count === 0) return res.status(410).json({ message: USED });

    const known = await prisma.friendship.findMany({
      where: { OR: [{ senderId: ownerId, receiverId: guestId }, { senderId: guestId, receiverId: ownerId }] }
    });
    if (!known.some((f) => f.status === "ACCEPTED")) {
      const pair = known[0] ?? { senderId: ownerId, receiverId: guestId };
      const friendship = await prisma.friendship.upsert({
        where: { senderId_receiverId: { senderId: pair.senderId, receiverId: pair.receiverId } },
        create: { senderId: ownerId, receiverId: guestId, status: "ACCEPTED" },
        update: { status: "ACCEPTED" }
      });
      const guest = await prisma.user.findUnique({ where: { id: guestId }, ...personSelect });
      io.to(`user:${ownerId}`).emit("friend:request_accepted", { friendshipId: friendship.id, user: guest, viaLink: true });
      io.to(`user:${guestId}`).emit("friend:request_accepted", { friendshipId: friendship.id, user: owner, viaLink: true });
    }
    return res.json({ owner });
  });

  return router;
}

/** What the link shows in a browser. Opening it uses nothing up: messengers load it too, for the preview. */
export function createCallPageRouter() {
  const router = Router();
  router.get("/:token", rateLimit({ windowMs: 60_000, limit: 60 }), async (req, res) => {
    const token = String(req.params.token);
    const link = await findLink(token);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Robots-Tag", "noindex");
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
    return res
      .status(link ? 200 : 404)
      .type("html")
      .send(callPage(link && { token, name: link.owner.displayName }, req.get("user-agent") ?? ""));
  });
  return router;
}
