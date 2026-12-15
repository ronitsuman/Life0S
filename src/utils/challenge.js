const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const CHALLENGE_LENGTH = 35;

export function isCalendarDate(value) {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day;
}

export function createChallenge(startedAt) {
  if (!isCalendarDate(startedAt)) throw new TypeError("A valid local calendar date is required.");
  return { startedAt, checkedDays: [], updatedAt: Date.now() };
}

export function getChallengeStats(challenge, today) {
  const startedAt = isCalendarDate(challenge?.startedAt) ? challenge.startedAt : null;
  if (!startedAt || !isCalendarDate(today)) {
    return { started: false, finished: false, todayChecked: false, done: 0, day: 1, percent: 0, week: 0, checkedDays: [] };
  }

  const checkedDays = [...new Set((Array.isArray(challenge.checkedDays) ? challenge.checkedDays : [])
    .filter(date => isCalendarDate(date) && date >= startedAt && date <= today))]
    .sort()
    .slice(0, CHALLENGE_LENGTH);
  const done = checkedDays.length;
  const todayChecked = checkedDays.includes(today);
  const finished = done >= CHALLENGE_LENGTH;
  // The displayed step is always the next check-in. Completing today's check-in
  // advances the next step immediately, while the daily button stays locked today.
  const day = finished ? CHALLENGE_LENGTH : Math.min(CHALLENGE_LENGTH, done + 1);

  return {
    started: true,
    finished,
    todayChecked,
    done,
    day,
    percent: Math.round(done / CHALLENGE_LENGTH * 100),
    week: Math.min(4, Math.floor((Math.max(1, day) - 1) / 7)),
    checkedDays
  };
}

export function recordDailyCheckin(challenge, today, updatedAt = Date.now()) {
  const stats = getChallengeStats(challenge, today);
  if (!stats.started || today < challenge.startedAt || stats.finished || stats.todayChecked) {
    const reason = !stats.started || today < challenge.startedAt
      ? "not-started"
      : stats.finished ? "finished" : "already-checked";
    return { challenge, added: false, reason };
  }

  return {
    added: true,
    reason: null,
    challenge: {
      startedAt: challenge.startedAt,
      checkedDays: [...stats.checkedDays, today],
      updatedAt
    }
  };
}

export function mergeChallengeProgress(current, incoming) {
  const currentStart = isCalendarDate(current?.startedAt) ? current.startedAt : null;
  const incomingStart = isCalendarDate(incoming?.startedAt) ? incoming.startedAt : null;
  if (!currentStart) return incoming || { startedAt: null, checkedDays: [], updatedAt: 0 };
  if (!incomingStart) return current;
  if (currentStart !== incomingStart) {
    return (Number(incoming.updatedAt) || 0) >= (Number(current.updatedAt) || 0) ? incoming : current;
  }

  const checkedDays = [...new Set([
    ...(Array.isArray(current.checkedDays) ? current.checkedDays : []),
    ...(Array.isArray(incoming.checkedDays) ? incoming.checkedDays : [])
  ].filter(isCalendarDate).filter(date => date >= currentStart))]
    .sort()
    .slice(0, CHALLENGE_LENGTH);
  return {
    startedAt: currentStart,
    checkedDays,
    updatedAt: Math.max(Number(current.updatedAt) || 0, Number(incoming.updatedAt) || 0)
  };
}
