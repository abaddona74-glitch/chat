import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import sharp from "sharp";
import { env } from "../config/env.js";
import { authRequired } from "../middleware/auth.js";

const uploadDir = path.resolve(process.cwd(), env.UPLOAD_DIR);
fs.mkdirSync(uploadDir, { recursive: true });

export const BLOCKED_EXTENSIONS = new Set([
  ".exe", ".bat", ".cmd", ".sh", ".bash", ".vbs", ".vbe", ".msi", ".com", ".scr", ".pif",
  ".hta", ".cpl", ".jar", ".ps1", ".ps2", ".psc1", ".psc2", ".php", ".phtml", ".cgi"
]);

export const uploadStorage = multer.diskStorage({
  destination: (_, __, cb) => {
    cb(null, uploadDir);
  },
  filename: (_, file, cb) => {
    const rawExt = path.extname(file.originalname).toLowerCase();
    const safeExt = rawExt.replace(/[^a-z0-9._-]/g, "");
    if (BLOCKED_EXTENSIONS.has(safeExt)) {
      return cb(new Error("Xavfsizlik nuqtai nazaridan bajariluvchi (executable) fayllarni yuklash taqiqlangan."), "");
    }
    const name = `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt || ""}`;
    cb(null, name);
  }
});

const upload = multer({
  storage: uploadStorage,
  limits: {
    fileSize: 500 * 1024 * 1024 // 500MB gacha ruxsat
  }
});

/** What a message needs to know about a stored file; makes a thumbnail for photos. */
export async function describeUpload(file: Express.Multer.File) {
  const url = `/uploads/${file.filename}`;
  let thumbUrl = url;

  // Agar rasm bo'lsa (JPEG, PNG, WEBP), tezkor thumbnail yaratamiz
  const mime = (file.mimetype || "").toLowerCase();
  if (mime.startsWith("image/") && !mime.includes("svg") && !mime.includes("gif")) {
    try {
      const thumbFilename = `${path.parse(file.filename).name}_thumb.webp`;
      await sharp(file.path)
        .rotate() // EXIF orientation bo'yicha to'g'irlash
        .resize(320, 320, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 80 })
        .toFile(path.join(uploadDir, thumbFilename));
      thumbUrl = `/uploads/${thumbFilename}`;
    } catch (error) {
      console.error("Thumbnail yaratishda xatolik:", error);
    }
  }

  return {
    url,
    thumbUrl,
    fileName: file.originalname,
    fileMime: file.mimetype,
    fileSize: file.size
  };
}

const router = Router();
router.use(authRequired);

router.post("/", (req, res) => {
  upload.single("file")(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || "Fayl yuklashda xatolik." });
    }

    if (!req.file) {
      return res.status(400).json({ message: "Fayl topilmadi." });
    }

    return res.status(201).json(await describeUpload(req.file));
  });
});

export { router as uploadRouter };
