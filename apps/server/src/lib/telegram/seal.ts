import crypto from "node:crypto";

/** Encrypts a Telegram session. It opens only for the same user, so a row copied to another account is useless. */
export function seal(text: string, userId: string, keyHex: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv).setAAD(Buffer.from(userId));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/** Throws when the key or the user is another one, or the text was changed. */
export function unseal(sealed: string, userId: string, keyHex: string): string {
  const all = Buffer.from(sealed, "base64");
  const decipher = crypto
    .createDecipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), all.subarray(0, 12), { authTagLength: 16 })
    .setAAD(Buffer.from(userId))
    .setAuthTag(all.subarray(12, 28));
  return Buffer.concat([decipher.update(all.subarray(28)), decipher.final()]).toString("utf8");
}
