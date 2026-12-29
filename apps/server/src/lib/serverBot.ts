import fs from "node:fs";
import path from "node:path";
import type { User } from "@prisma/client";
import sharp from "sharp";
import type { Server } from "socket.io";
import { env } from "../config/env.js";
import { callbackQueryId } from "./botFormat.js";
import { botUpdates, hashBotSecret, newBotSecret, type BotAccount } from "./bots.js";
import { prisma } from "./prisma.js";

/** Bots that live in the server itself. Nobody owns them and their tokens are never known. */

type ServerBot = {
  /** What the account is found by. Nobody can register an address at bots.invalid. */
  email: string;
  name: string;
  description: string;
  commands: { command: string; description: string }[];
  /** An Iconsax path on a colour. */
  avatar: { file: string; color: string; icon: string };
};

async function makeAvatar({ file: name, color, icon }: ServerBot["avatar"]) {
  const file = path.resolve(process.cwd(), env.UPLOAD_DIR, name);
  if (!fs.existsSync(file)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="${color}"/><g transform="translate(56 56) scale(6)"><path fill="#fff" d="${icon}"/></g></svg>`;
    await sharp(Buffer.from(svg)).png().toFile(file);
  }
  return `/uploads/${name}`;
}

export async function findOrCreateServerBot({ email, name, description, commands, avatar }: ServerBot): Promise<BotAccount> {
  const details = { description, commands };
  const avatarUrl = await makeAvatar(avatar);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email },
      update: { avatarUrl, displayName: name },
      create: { email, passwordHash: "!", displayName: name, avatarUrl, isBot: true, isEmailVerified: true }
    });
    const bot = await tx.bot.upsert({
      where: { userId: user.id },
      update: details,
      // Owned by itself, so it is in nobody's list of bots and can't be deleted or given a new token.
      create: { ...details, userId: user.id, ownerId: user.id, tokenHash: hashBotSecret(newBotSecret()), allowedUpdates: ["message", "callback_query"] }
    });
    return { ...user, bot };
  });
}

/** The bot's message whose button was pressed. */
export type Pressed = { id: string; text: string | null };

/** Calls `answer` for everything people write to the bot and for every button they press, once each. */
export function listenToBot(
  io: Server,
  bot: BotAccount,
  answer: (person: User, text: string, pressed: Pressed | null) => Promise<void>
) {
  const fail = (error: unknown) => console.error(`[${bot.displayName}]`, error);
  const take = async () => {
    const updates = await prisma.botUpdate.findMany({
      where: { botId: bot.id },
      include: { message: { include: { sender: true, recipient: true } } },
      orderBy: { id: "asc" }
    });
    for (const { id, kind, message, data } of updates) {
      // Whoever deletes it runs it, so a command is never run twice.
      if ((await prisma.botUpdate.deleteMany({ where: { id } })).count === 0 || !message) continue;
      const pressed = kind === "callback_query";
      const person = pressed ? message.recipient : message.sender;
      if (pressed) {
        io.to(`user:${person.id}`).emit("bot:callback-answer", { queryId: callbackQueryId(person.publicId, id), text: null });
      }
      void answer(person, (pressed ? data : message.text) ?? "", pressed ? message : null).catch(fail);
    }
  };
  botUpdates.on(bot.id, () => void take().catch(fail));
  void take().catch(fail);
}
