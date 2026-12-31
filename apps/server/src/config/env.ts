import { config } from "dotenv";
import { z } from "zod";

config();

/** Optional; `NAME=` with nothing after it counts as not set. */
const filled = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_URL: z.string().min(1),
  PUBLIC_BASE_URL: z.string().url(),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16, "JWT_SECRET kamida 16 ta belgi bo'lishi kerak."),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().email(),
  EMAIL_CODE_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  RESET_CODE_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  ACCESS_TOKEN_TTL: z.string().min(2).optional(),
  UPLOAD_DIR: z.string().min(1).default("uploads"),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  MOBILE_DEEP_LINK_URL: z.string().min(1).optional(),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().min(1).optional(),
  FIREBASE_SERVICE_ACCOUNT_FILE: z.string().min(1).optional(),
  /** Tests only: lets webhooks go to http and to private addresses. */
  BOT_WEBHOOK_ALLOW_LOCAL: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  /** Shared with the TURN server; without it calls go only peer to peer. */
  TURN_SECRET: z.string().min(16).optional(),
  UPDATE_NOTIFY_TOKEN: z.string().min(12).optional(),
  /** Lets the "usta" on the administrator's computer in; without it there are no such doors. */
  WORKER_TOKEN: z.string().min(32).optional(),
  /** From my.telegram.org. Without all three of these nobody can link their Telegram. */
  TELEGRAM_API_ID: filled(z.coerce.number().int().positive()),
  TELEGRAM_API_HASH: filled(z.string().min(16)),
  /** 32 bytes in hex; encrypts the Telegram sessions in the database. If it is lost, everyone links again. */
  TELEGRAM_SESSION_KEY: filled(z.string().regex(/^[\da-f]{64}$/i, "TELEGRAM_SESSION_KEY 64 ta hex belgi bo'lishi kerak."))
});

export const env = envSchema.parse(process.env);
