import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { Server } from "socket.io";
import { z } from "zod";
import { beginLink, cancelLink, choosePeople, givePassword, listPeople, telegramState, unlink } from "../lib/telegram/accounts.js";
import { explain } from "../lib/telegram/clients.js";
import { authRequired } from "../middleware/auth.js";

/** Linking one's own Telegram and choosing whom to write to there. */
export function createTelegramRouter(io: Server) {
  const router = Router();
  router.use(authRequired);

  const perUser = (max: number) =>
    rateLimit({
      windowMs: 10 * 60_000,
      limit: max,
      keyGenerator: (req) => req.user!.id,
      message: { message: "Juda ko'p urinish. Birozdan keyin qaytadan urinib ko'ring." }
    });

  router.get("/", async (req, res) => {
    // A sign-in link must not stay in any cache.
    res.setHeader("Cache-Control", "no-store");
    return res.json(await telegramState(req.user!.id));
  });

  router.post("/link", perUser(10), async (req, res) => {
    await beginLink(io, req.user!.id);
    return res.json({ ok: true });
  });

  router.delete("/link", (req, res) => {
    cancelLink(req.user!.id);
    return res.json({ ok: true });
  });

  const passwordSchema = z.object({ password: z.string().min(1).max(256) });
  router.post("/password", perUser(10), (req, res) => {
    const parsed = passwordSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Parolni kiriting." });
    if (!givePassword(req.user!.id, parsed.data.password)) {
      return res.status(409).json({ message: "Ulash vaqti tugagan. Qaytadan boshlang." });
    }
    return res.json({ ok: true });
  });

  router.delete("/", async (req, res) => res.json({ loggedOut: await unlink(io, req.user!.id) }));

  router.get("/people", perUser(30), async (req, res) => {
    try {
      const people = await listPeople(req.user!.id);
      return people ? res.json({ people }) : res.status(409).json({ message: "Telegram ulanmagan." });
    } catch (error) {
      return res.status(502).json({ message: explain(error) });
    }
  });

  const chosenSchema = z.object({ ids: z.array(z.string().regex(/^\d{1,16}$/)).max(500) });
  router.put("/people", perUser(30), async (req, res) => {
    const parsed = chosenSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Noto'g'ri so'rov." });
    try {
      const problem = await choosePeople(io, req.user!.id, parsed.data.ids);
      return problem ? res.status(400).json({ message: problem }) : res.json({ ok: true });
    } catch (error) {
      return res.status(502).json({ message: explain(error) });
    }
  });

  return router;
}
