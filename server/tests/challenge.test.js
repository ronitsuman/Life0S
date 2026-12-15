import test from "node:test";
import assert from "node:assert/strict";
import {
  createChallenge,
  getChallengeStats,
  mergeChallengeProgress,
  recordDailyCheckin
} from "../../src/utils/challenge.js";

test("a new challenge starts at check-in 1 with no completion", () => {
  const challenge = createChallenge("2026-12-01");
  const stats = getChallengeStats(challenge, "2026-12-01");
  assert.equal(stats.started, true);
  assert.equal(stats.day, 1);
  assert.equal(stats.done, 0);
  assert.equal(stats.percent, 0);
  assert.equal(stats.todayChecked, false);
});

test("a daily check-in is recorded exactly once per calendar day", () => {
  const challenge = createChallenge("2026-12-01");
  const first = recordDailyCheckin(challenge, "2026-12-01", 10);
  const second = recordDailyCheckin(first.challenge, "2026-12-01", 20);
  assert.equal(first.added, true);
  assert.equal(second.added, false);
  assert.equal(second.reason, "already-checked");
  assert.deepEqual(first.challenge.checkedDays, ["2026-12-01"]);
  assert.equal(getChallengeStats(first.challenge, "2026-12-01").day, 2);
});

test("missed calendar days do not reset the next check-in number", () => {
  const challenge = {
    startedAt: "2026-12-01",
    checkedDays: ["2026-12-01", "2026-12-03"],
    updatedAt: 30
  };
  const stats = getChallengeStats(challenge, "2026-12-05");
  assert.equal(stats.done, 2);
  assert.equal(stats.day, 3);
  assert.equal(stats.todayChecked, false);
});

test("future, pre-start and invalid check-in dates are not counted", () => {
  const challenge = {
    startedAt: "2026-12-05",
    checkedDays: ["2026-12-04", "2026-12-05", "2026-12-20", "2026-02-30"],
    updatedAt: 30
  };
  const stats = getChallengeStats(challenge, "2026-12-10");
  assert.deepEqual(stats.checkedDays, ["2026-12-05"]);
  assert.equal(stats.done, 1);
});

test("a completed challenge cannot accept a thirty-sixth check-in", () => {
  const checkedDays = Array.from({ length: 35 }, (_, index) =>
    new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10)
  );
  const challenge = { startedAt: checkedDays[0], checkedDays, updatedAt: 99 };
  const stats = getChallengeStats(challenge, "2026-02-20");
  const result = recordDailyCheckin(challenge, "2026-02-20", 100);
  assert.equal(stats.finished, true);
  assert.equal(stats.done, 35);
  assert.equal(stats.percent, 100);
  assert.equal(result.added, false);
  assert.equal(result.reason, "finished");
});

test("same-challenge progress merges check-ins from multiple devices", () => {
  const merged = mergeChallengeProgress(
    { startedAt: "2026-12-01", checkedDays: ["2026-12-01"], updatedAt: 10 },
    { startedAt: "2026-12-01", checkedDays: ["2026-12-03"], updatedAt: 20 }
  );
  assert.deepEqual(merged.checkedDays, ["2026-12-01", "2026-12-03"]);
  assert.equal(merged.updatedAt, 20);
});

test("a device date before the challenge start cannot create a check-in", () => {
  const challenge = createChallenge("2026-12-10");
  const result = recordDailyCheckin(challenge, "2026-12-09", 100);
  assert.equal(result.added, false);
  assert.equal(result.reason, "not-started");
  assert.deepEqual(result.challenge.checkedDays, []);
});
