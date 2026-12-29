import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = fs.readFileSync(new URL("../src/lib/clockDial.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { angleOf, hourAt, minuteAt, nearestTurn, typeDigit, monthDays } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

test("a point on the dial gives its angle from 12 o'clock", () => {
  assert.deepEqual([angleOf(0, -5), angleOf(5, 0), angleOf(0, 5), angleOf(-5, 0)], [0, 90, 180, 270]);
});

test("the hour stays in its half of the day, and 12 is the start of it", () => {
  assert.deepEqual([hourAt(0, 9), hourAt(0, 21), hourAt(330, 9), hourAt(330, 21), hourAt(350, 21)], [0, 12, 11, 23, 12]);
});

test("a press takes the number next to it, a drag every minute", () => {
  assert.equal(minuteAt(96, true), 15);
  assert.equal(minuteAt(96, false), 16);
  assert.equal(minuteAt(102, true), 17);
  assert.equal(minuteAt(354, true), 0);
  assert.equal(minuteAt(354, false), 59);
});

test("the hand goes the short way round", () => {
  assert.equal(nearestTurn(354, 0), 360);
  assert.equal(nearestTurn(360, 354), 354);
  assert.equal(nearestTurn(720, 90), 810);
  assert.equal(nearestTurn(0, 354), -6);
});

test("typed digits make the hour or the minute", () => {
  assert.deepEqual(typeDigit("", "2", 23), { typed: "2", value: 2, done: false });
  assert.deepEqual(typeDigit("2", "3", 23), { typed: "23", value: 23, done: true });
  assert.deepEqual(typeDigit("", "7", 23), { typed: "7", value: 7, done: true });
  assert.deepEqual(typeDigit("2", "9", 23), { typed: "9", value: 9, done: true });
  assert.deepEqual(typeDigit("0", "5", 59), { typed: "05", value: 5, done: true });
});

test("a month starts under its weekday", () => {
  const december = monthDays(2026, 11);
  assert.equal(december.indexOf(1), 1);
  assert.equal(december.at(-1), 31);
  assert.equal(monthDays(2027, 1).length, 28);
  assert.equal(monthDays(2028, 1).at(-1), 29);
});
