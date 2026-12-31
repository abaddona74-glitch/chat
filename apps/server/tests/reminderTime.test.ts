import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, isRealDay, isTimeZone, JUST_CALL, nextTime, readAsked, readTyped, repeatName, toMoment } from "../src/lib/reminderTime.js";

const TZ = "Asia/Tashkent";
/** Tuesday, 21:00 in Tashkent. */
const NOW = new Date("2026-12-29T16:00:00Z");
const read = (words: string) => {
  const typed = readTyped(words, NOW, TZ);
  return typed && { ...typed, at: typed.at.toISOString() };
};

test("a time that is over today means tomorrow", () => {
  assert.deepEqual(read("20:00 da zalga borish"), { text: "zalga borish", days: [], minuteOfDay: 1200, at: "2026-12-30T15:00:00.000Z" });
  assert.equal(read("22:15 suv ichish")?.at, "2026-12-29T17:15:00.000Z");
});

test("named days", () => {
  assert.equal(read("ertaga 9:00 dars")?.at, "2026-12-30T04:00:00.000Z");
  assert.equal(read("Indinga soat 9:00 da dars")?.at, "2026-12-31T04:00:00.000Z");
  assert.equal(read("bugun 20:00 kech")?.at, "2026-12-29T15:00:00.000Z");
  assert.deepEqual(read("juma 18:00 futbol"), { text: "futbol", days: [], minuteOfDay: 1080, at: "2027-01-01T13:00:00.000Z" });
});

test("repeating", () => {
  assert.deepEqual(read("har kuni 7:30 yugurish"), { text: "yugurish", days: [1, 2, 3, 4, 5, 6, 7], minuteOfDay: 450, at: "2026-12-30T02:30:00.000Z" });
  assert.deepEqual(read("Har dushanba 09:00 majlis")?.days, [1]);
  assert.deepEqual(read("juma, dushanba va chorshanba kunlari 18:00 da zal")?.days, [1, 3, 5]);
  assert.deepEqual(read("shanba, yakshanba 10:00 dam")?.days, [6, 7]);
  assert.deepEqual(read("ish kunlari 8:00 turish")?.days, [1, 2, 3, 4, 5]);
});

test("dates", () => {
  assert.equal(read("05.01 10:00 imtihon")?.at, "2027-01-05T05:00:00.000Z");
  assert.equal(read("31.12.2026 23:00 bayram")?.at, "2026-12-31T18:00:00.000Z");
  assert.equal(read("31.02 10:00 yo'q kun"), null);
});

test("in a while, with any apostrophe", () => {
  assert.equal(read("10 daqiqadan keyin choy")?.at, "2026-12-29T16:10:00.000Z");
  assert.equal(read("2 soatdan so’ng o‘yin")?.at, "2026-12-29T18:00:00.000Z");
});

test("what is not a reminder", () => {
  for (const words of ["salom", "20:00", "25:00 xato", "12:75 xato", "", "narxi 20:00 emas"]) assert.equal(read(words), null, words);
});

test("asking for a call", () => {
  const asked = (words: string) => {
    const found = readAsked(words, NOW, TZ);
    return found && [found.call, found.text, found.at.toISOString().slice(5, 16), found.days.length];
  };
  const inFive = "12-29T16:05";
  for (const words of [
    "5 daqiqadan keyin menga qo'ng'iroq qil",
    "5 daqiqadan keyin manga qongiroq qivor",
    "Manga tel qivor 5 daqiqadan keyin",
    "menga 5 daqiqadan keyin qo‘ng‘iroq qiling!",
    "5 minutdan keyin qo'ng'iroq qil",
    "5 daqiqadan keyin call me",
    "5 daqiqadan keyin menga qo'ng'iroq qilib eslat",
    "5 daqiqadan keyin telefon qil manga"
  ]) assert.deepEqual(asked(words), [true, JUST_CALL, inFive, 0], words);
  for (const words of [
    "5 daqiqadan keyin menga qo'ng'iroq qil, choy ichish",
    "5 daqiqadan keyin choy ichish, menga qo'ng'iroq qil",
    "menga qo'ng'iroq qil: 5 daqiqadan keyin choy ichish",
    "menga 5 daqiqadan keyin qo'ng'iroq qil choy ichish"
  ]) assert.deepEqual(asked(words), [true, "choy ichish", inFive, 0], words);
  assert.deepEqual(asked("20:00 da menga qo'ng'iroq qil"), [true, JUST_CALL, "12-30T15:00", 0]);
  assert.deepEqual(asked("ertaga menga 9:00 da qo'ng'iroq qil"), [true, JUST_CALL, "12-30T04:00", 0]);
  assert.deepEqual(asked("har kuni 7:30 da menga tel qil, yugurish"), [true, "yugurish", "12-30T02:30", 7]);
});

test("calling somebody else is a task", () => {
  for (const task of ["onamga qo'ng'iroq qil", "qo'ng'iroq qilish", "Aliga ayt, menga tel qilsin", "Aliga menga qo'ng'iroq qil deb yoz", "qo'ng'iroq qil onamga", "menga pul berishadi", "choy!"]) {
    const found = readAsked(`5 daqiqadan keyin ${task}`, NOW, TZ);
    assert.deepEqual([found?.call, found?.text], [false, task], task);
  }
  for (const words of ["menga qo'ng'iroq qil", "salom", "20:00", ""]) assert.equal(readAsked(words, NOW, TZ), null, words);
});

test("the next repeat is always later", () => {
  const repeat = { days: [2], minuteOfDay: 21 * 60, timeZone: TZ };
  assert.equal(nextTime(repeat, NOW).toISOString(), "2027-01-05T16:00:00.000Z");
  assert.equal(nextTime(repeat, new Date(NOW.getTime() - 1)).toISOString(), "2026-12-29T16:00:00.000Z");
});

test("clocks that are moved in summer keep the time on the wall", () => {
  const at = (month: number, day: number) => toMoment({ year: 2026, month, day }, 8 * 60, "Europe/Berlin").toISOString();
  assert.equal(at(3, 28), "2026-03-28T07:00:00.000Z");
  assert.equal(at(3, 29), "2026-03-29T06:00:00.000Z");
  assert.equal(at(10, 25), "2026-10-25T07:00:00.000Z");
});

test("words and checks", () => {
  assert.equal(clock(65), "01:05");
  assert.equal(repeatName([1, 2, 3, 4, 5]), "Ish kunlari");
  assert.equal(repeatName([1, 3]), "Har dushanba, chorshanba");
  assert.equal(isTimeZone("Asia/Tashkent"), true);
  assert.equal(isTimeZone("Mars/Base"), false);
  assert.equal(isRealDay({ year: 2027, month: 2, day: 29 }), false);
});
