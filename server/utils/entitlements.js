export const FREE_TRIAL_DAYS = 5;

export function hasActivePremium(user, now = new Date()) {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.plan !== "premium" || user.subscriptionStatus !== "active") return false;
  return !user.subscriptionExpiresAt || new Date(user.subscriptionExpiresAt).getTime() > now.getTime();
}

export function hasActiveTrial(user, now = new Date()) {
  if (!user?.trialEndsAt) return false;
  return new Date(user.trialEndsAt).getTime() > now.getTime();
}

export function hasTrackingAccess(user, now = new Date()) {
  return hasActivePremium(user, now) || hasActiveTrial(user, now);
}

export function getPublicEntitlements(user, now = new Date()) {
  const premium = hasActivePremium(user, now);
  const trial = !premium && hasActiveTrial(user, now);
  const expired = user?.plan === "premium" && user?.subscriptionStatus === "active" && user?.subscriptionExpiresAt && new Date(user.subscriptionExpiresAt) <= now;
  return {
    plan: premium ? "premium" : "free",
    subscriptionStatus: premium ? "active" : expired ? "expired" : user?.subscriptionStatus || "none",
    subscriptionExpiresAt: user?.subscriptionExpiresAt || null,
    trialStartedAt: user?.trialStartedAt || null,
    trialEndsAt: user?.trialEndsAt || null,
    trialActive: trial,
    canTrack: premium || trial,
    readOnly: !premium && !trial,
    historyDays: premium ? null : 5,
    reminderCustomisation: premium,
    reminderLimit: premium ? 20 : 1
  };
}