import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import ts from "typescript";

// Only the pure part: the module's requests need the app around them.
const source = fs.readFileSync(new URL("../src/lib/reminders.ts", import.meta.url), "utf8").replace(/^import .*api.*$/m, "const api = {} as any;");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { describeTime, dateField, timeLeft } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

const now = new Date(2026, 11, 29, 21, 0);
const once = (...at) => ({ days: [], minuteOfDay: 0, nextAt: new Date(...at).toISOString(), againAt: null });

test("one time is named by its day", () => {
  assert.equal(describeTime(once(2026, 11, 29, 22, 5), now), "Bugun, 22:05");
  assert.equal(describeTime(once(2026, 11, 30, 9, 0), now), "Ertaga, 09:00");
  assert.equal(describeTime(once(2026, 11, 31, 9, 0), now), "31.12, 09:00");
  assert.equal(describeTime(once(2027, 0, 5, 9, 0), now), "05.01.2027, 09:00");
});

test("repeating and put off", () => {
  const every = { days: [1, 2, 3, 4, 5, 6, 7], minuteOfDay: 450, nextAt: new Date(2026, 11, 30, 7, 30).toISOString(), againAt: null };
  assert.equal(describeTime(every, now), "Har kuni, 07:30");
  assert.equal(describeTime({ ...every, days: [1, 2, 3, 4, 5] }, now), "Ish kunlari, 07:30");
  assert.equal(describeTime({ ...every, days: [1, 5] }, now), "Du, Ju, 07:30");
  assert.equal(describeTime({ ...every, againAt: new Date(2026, 11, 29, 21, 10).toISOString() }, now), "Har kuni, 07:30 (yana: Bugun, 21:10)");
  assert.equal(dateField(now), "2026-12-29");
});

test("what is left until the nearest time", () => {
  assert.equal(timeLeft(once(2026, 11, 29, 21, 12), now), "12 daqiqa qoldi");
  assert.equal(timeLeft(once(2026, 11, 29, 21, 12), new Date(2026, 11, 29, 21, 0, 30)), "12 daqiqa qoldi");
  assert.equal(timeLeft(once(2026, 11, 29, 21, 0, 59), now), "59 soniya qoldi");
  assert.equal(timeLeft(once(2026, 11, 29, 21, 1), now), "1 daqiqa qoldi");
  assert.equal(timeLeft(once(2026, 11, 29, 22, 0), now), "1 soat qoldi");
  assert.equal(timeLeft(once(2026, 11, 30, 7, 30), now), "10 soat 30 daqiqa qoldi");
  assert.equal(timeLeft(once(2026, 11, 30, 21, 0), now), "1 kun qoldi");
  assert.equal(timeLeft(once(2027, 0, 1, 0, 5), now), "2 kun 3 soat qoldi");
  assert.equal(timeLeft(once(2026, 11, 29, 20, 59), now), "Hozir");
  assert.equal(timeLeft({ ...once(2026, 11, 30, 7, 30), againAt: new Date(2026, 11, 29, 21, 10).toISOString() }, now), "10 daqiqa qoldi");
});
