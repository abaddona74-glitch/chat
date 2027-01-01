import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { MessageType } from "@prisma/client";
import type { FileLocation, MessageMedia, TelegramClient, Thumbnail } from "@mtcute/node";
import sharp from "sharp";
import { env } from "../../config/env.js";
import { BLOCKED_EXTENSIONS } from "../../routes/upload.js";

const MAX_BYTES = 50 * 1024 * 1024;
/** Other people's files must not fill the disk the database is on. */
const MIN_FREE_BYTES = 3 * 1024 ** 3;
const STALL_TIMEOUT_MS = 60_000;
const uploadDir = path.resolve(process.cwd(), env.UPLOAD_DIR);

type Media = NonNullable<MessageMedia>;
type Found = {
  file: FileLocation;
  type?: MessageType;
  name: string;
  mime: string;
  seconds?: number;
  /** The still picture of a video. */
  poster?: Thumbnail;
};

/** The apps draw a file with this type without a bubble. */
const STICKER = ";sticker";

/** Without the blurred strip and the outline, which aren't pictures of their own. */
const pictureOf = (thumbnails: readonly Thumbnail[]) =>
  thumbnails.filter((t) => !t.isVideo && !["i", "j"].includes(t.type)).sort((a, b) => b.width - a.width)[0];

function find(media: Media): Found | null {
  // Meant to be seen once: no copy is made.
  if ("ttlSeconds" in media && media.ttlSeconds) return null;
  switch (media.type) {
    case "photo":
      return { file: media, name: "Rasm.jpg", mime: "image/jpeg" };
    case "video":
      return {
        file: media, name: media.fileName ?? "Video.mp4", mime: media.mimeType,
        seconds: media.duration, poster: pictureOf(media.thumbnails)
      };
    case "voice":
      return { file: media, type: MessageType.VOICE, name: "Ovozli xabar.ogg", mime: "audio/ogg", seconds: media.duration };
    case "audio": {
      const title = [media.performer, media.title].filter(Boolean).join(" - ") || "Audio";
      return { file: media, name: media.fileName ?? `${title}.mp3`, mime: media.mimeType, seconds: media.duration };
    }
    case "document":
      return { file: media, name: media.fileName ?? "Fayl", mime: media.mimeType };
    case "sticker": {
      const name = `${media.emoji} Stiker`.trim();
      if (media.sourceType === "video") return { file: media, name: `${name}.webm`, mime: `video/webm${STICKER}` };
      // An animated one is a drawing the apps can't play, so its picture stands in for it.
      const file = media.sourceType === "animated" ? pictureOf(media.thumbnails) : media;
      return file ? { file, name: `${name}.webp`, mime: `image/webp${STICKER}` } : null;
    }
    default:
      return null;
  }
}

/** The name comes from a stranger and is used when the file is saved on somebody's disk. */
const safeName = (name: string) =>
  name
    .split(/[\\/]/)
    .pop()!
    // Also the marks that turn text around: with them "gpj.exe" can look like "exe.jpg".
    .replace(/[\u0000-\u001f\u007f<>:"|?*\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .slice(-120)
    .replace(/[. ]+$/, "") || "Fayl";

const safeMime = (mime: string) => (/^[\w.+-]+\/[\w.+-]+(;sticker)?$/.test(mime) ? mime.toLowerCase() : "application/octet-stream");

const remove = (...names: (string | null)[]) =>
  Promise.all(names.map((name) => name && fs.promises.rm(path.join(uploadDir, path.basename(name)), { force: true })));

async function download(client: TelegramClient, file: FileLocation, name: string): Promise<number> {
  let size = 0;
  // Not the library's downloadToFile: when stopped it deletes the file in an event listener, and an error there ends the server.
  const chunks = async function* () {
    for await (const chunk of client.downloadAsIterable(file, { stallTimeout: STALL_TIMEOUT_MS })) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new Error("the file is larger than Telegram said");
      yield chunk;
    }
  };
  try {
    await pipeline(chunks, fs.createWriteStream(path.join(uploadDir, name)));
    return size;
  } catch (error) {
    await remove(name);
    throw error;
  }
}

/** A small picture for lists and posters; without one the message is still fine. */
async function makeThumb(from: string | Uint8Array, name: string): Promise<string | null> {
  try {
    await sharp(from).rotate().resize(320, 320, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(uploadDir, name));
    return `/uploads/${name}`;
  } catch {
    await remove(name);
    return null;
  }
}

/** Copies the file of a message to this server. Null when it stays in Telegram: too large, seen once, or a program. */
export async function saveFile(client: TelegramClient, media: Media) {
  const found = find(media);
  if (!found || (found.file.fileSize ?? 0) > MAX_BYTES) return null;
  const fileName = safeName(found.name);
  const extension = path.extname(fileName).toLowerCase().replace(/[^a-z0-9.]/g, "");
  if (BLOCKED_EXTENSIONS.has(extension)) return null;
  const disk = await fs.promises.statfs(uploadDir);
  if (disk.bavail * disk.bsize < MIN_FREE_BYTES) throw new Error("Diskda joy kam, Telegram fayli olinmadi");

  // Whoever knows the address can open the file, so it can't be guessed.
  const id = randomBytes(16).toString("hex");
  const name = id + extension;
  const fileSize = await download(client, found.file, name);
  const fileMime = safeMime(found.mime);
  let thumbUrl: string | null = null;
  if (found.poster) {
    const poster = await client.downloadAsBuffer(found.poster, { stallTimeout: STALL_TIMEOUT_MS }).catch(() => null);
    thumbUrl = poster && (await makeThumb(poster, `${id}_thumb.webp`));
  } else if (/^image\/(?!svg|gif)/.test(fileMime)) {
    thumbUrl = await makeThumb(path.join(uploadDir, name), `${id}_thumb.webp`);
  }
  return {
    type: found.type ?? MessageType.FILE,
    fileUrl: `/uploads/${name}`,
    thumbUrl,
    fileName,
    fileMime,
    fileSize,
    durationSec: found.seconds === undefined ? null : Math.round(found.seconds)
  };
}

export const removeFile = ({ fileUrl, thumbUrl }: { fileUrl: string; thumbUrl: string | null }) => remove(fileUrl, thumbUrl);
