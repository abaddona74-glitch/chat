// Run: node --experimental-strip-types --test tests/presenceStatus.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { presenceStatus, withoutAfk } from "../src/lib/presenceStatus.ts";

const game = { name: "Pacific Drive", text: "Pacific Drive o'ynamoqda", emoji: "🎮" };
const playing = { statusText: game.text, statusEmoji: "🎮" };
const nothing = { statusText: null, statusEmoji: null };
const text = (...args) => presenceStatus(...args).statusText;

test("playing, away and back", () => {
  assert.deepEqual(presenceStatus(playing, game, 0), playing);
  assert.equal(text(playing, game, 12), "Pacific Drive ochiq • AFK 12 daq");
  assert.equal(text(playing, game, 120), "Pacific Drive ochiq • AFK 2 soat");
});

test("no game", () => {
  assert.equal(text(nothing, null, 5), "AFK 5 daq");
  assert.deepEqual(presenceStatus(nothing, null, 0), nothing);
});

test("a typed status stays, also during a game", () => {
  const typed = { statusText: "Bandman", statusEmoji: "⛔" };
  assert.equal(text(typed, null, 5), "Bandman • AFK 5 daq");
  assert.equal(text(typed, game, 5), "Bandman • AFK 5 daq");
  assert.deepEqual(presenceStatus(typed, game, 0), typed);
});

test("AFK survives the server's 100 characters", () => {
  const long = text({ statusText: "a".repeat(100), statusEmoji: null }, null, 12);
  assert.equal(long.length, 100);
  assert.ok(long.endsWith(" • AFK 12 daq"));
});

test("withoutAfk", () => {
  assert.equal(withoutAfk("Bandman • AFK 12 daq"), "Bandman");
  assert.equal(withoutAfk("AFK 2 soat"), null);
  assert.equal(withoutAfk("AFK bo'laman"), "AFK bo'laman");
  assert.equal(withoutAfk(null), null);
});
