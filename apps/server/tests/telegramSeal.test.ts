// npx tsx --test apps/server/tests/telegramSeal.test.ts
import assert from "node:assert/strict";
import test from "node:test";
import { seal, unseal } from "../src/lib/telegram/seal.js";

const KEY = "0f".repeat(32);

test("opens with the same key for the same user", () => {
  assert.equal(unseal(seal("sessiya", "ali", KEY), "ali", KEY), "sessiya");
  assert.notEqual(seal("sessiya", "ali", KEY), seal("sessiya", "ali", KEY));
});

test("does not open for another user, with another key or when changed", () => {
  const sealed = seal("sessiya", "ali", KEY);
  const changed = Buffer.from(sealed, "base64");
  changed[changed.length - 1] ^= 1;
  assert.throws(() => unseal(sealed, "vali", KEY));
  assert.throws(() => unseal(sealed, "ali", "1f".repeat(32)));
  assert.throws(() => unseal(changed.toString("base64"), "ali", KEY));
});
