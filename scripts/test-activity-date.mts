import assert from "node:assert/strict";
import test from "node:test";
import {
  formatActivityDateTimeIst,
  formatIstDateTimeInput,
  parseIstDateTimeInputToIso,
  resolveActivityDateForSave,
  validateActivityDateTimeInput,
} from "../src/lib/activity-date.ts";

test("formatIstDateTimeInput converts UTC timestamps to Asia/Kolkata YYYY-MM-DDTHH:mm", () => {
  // 2026-12-30T05:52:03Z -> 2026-12-30 11:22 IST
  assert.equal(
    formatIstDateTimeInput(new Date("2026-12-30T05:52:03.000Z")),
    "2026-12-30T11:22",
  );

  // Crosses midnight into the next day in IST: 19:00 UTC -> 00:30 next day IST
  assert.equal(
    formatIstDateTimeInput(new Date("2026-12-31T19:00:00.000Z")),
    "2027-01-01T00:30",
  );

  // Midnight UTC -> 05:30 IST
  assert.equal(
    formatIstDateTimeInput(new Date("2026-01-01T00:00:00.000Z")),
    "2026-01-01T05:30",
  );
});

test("parseIstDateTimeInputToIso interprets input as +05:30 IST and rejects invalid values", () => {
  assert.equal(
    parseIstDateTimeInputToIso("2026-12-30T11:22"),
    "2026-12-30T05:52:00.000Z",
  );
  assert.equal(
    parseIstDateTimeInputToIso("2027-01-01T00:30"),
    "2026-12-31T19:00:00.000Z",
  );
  assert.equal(
    parseIstDateTimeInputToIso("2026-12-30T11:22:45"),
    "2026-12-30T05:52:45.000Z",
  );

  // Invalid strings and impossible calendar dates
  assert.equal(parseIstDateTimeInputToIso(""), null);
  assert.equal(parseIstDateTimeInputToIso("not-a-date"), null);
  assert.equal(parseIstDateTimeInputToIso("2026-02-30T10:00"), null);
  assert.equal(parseIstDateTimeInputToIso("2026-13-01T10:00"), null);
  assert.equal(parseIstDateTimeInputToIso("2026-01-01T25:00"), null);
});

test("validateActivityDateTimeInput allows past and current IST minute, blocks future", () => {
  const now = new Date("2026-12-30T05:52:30.000Z"); // 11:22:30 IST

  // Past date
  const past = validateActivityDateTimeInput("2026-12-29T18:15", now);
  assert.deepEqual(past, { ok: true, iso: "2026-12-29T12:45:00.000Z" });

  // Same minute (11:22:00 IST <= 11:22:30 IST)
  const sameMinute = validateActivityDateTimeInput("2026-12-30T11:22", now);
  assert.deepEqual(sameMinute, { ok: true, iso: "2026-12-30T05:52:00.000Z" });

  // Future minute (11:23:00 IST > 11:22:30 IST)
  const future = validateActivityDateTimeInput("2026-12-30T11:23", now);
  assert.equal(future.ok, false);
  if (!future.ok) {
    assert.match(future.error, /future/i);
  }

  // Empty
  const empty = validateActivityDateTimeInput("   ", now);
  assert.equal(empty.ok, false);
});

test("resolveActivityDateForSave uses save time when untouched and validates when touched", () => {
  const now = new Date("2026-12-30T06:00:15.123Z"); // 11:30:15.123 IST

  // Untouched -> exact save time, ignoring the earlier input value
  const untouched = resolveActivityDateForSave("2026-12-30T11:22", false, now);
  assert.deepEqual(untouched, { ok: true, iso: "2026-12-30T06:00:15.123Z" });

  // Touched with valid past time -> parsed IST time
  const touchedPast = resolveActivityDateForSave("2026-12-30T09:00", true, now);
  assert.deepEqual(touchedPast, { ok: true, iso: "2026-12-30T03:30:00.000Z" });

  // Touched with future time -> error
  const touchedFuture = resolveActivityDateForSave("2026-12-30T11:31", true, now);
  assert.equal(touchedFuture.ok, false);
});

test("formatActivityDateTimeIst renders in Asia/Kolkata and handles empty/invalid", () => {
  const formatted = formatActivityDateTimeIst("2026-12-31T19:00:00.000Z");
  // 2026-12-31T19:00:00Z is 1 Jan 2027, 12:30 am IST
  assert.match(formatted, /2027/);
  assert.match(formatted, /12:30/);

  assert.equal(formatActivityDateTimeIst(null), "—");
  assert.equal(formatActivityDateTimeIst(""), "—");
  assert.equal(formatActivityDateTimeIst("invalid"), "—");
});
