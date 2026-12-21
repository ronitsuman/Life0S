import cron from "node-cron";
import webpush from "web-push";
import User from "../models/User.js";
import PushSubscription from "../models/PushSubscription.js";
import ReminderDispatch from "../models/ReminderDispatch.js";

function zonedClock(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const weekdays = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: values.year + "-" + values.month + "-" + values.day,
    hour: Number(values.hour),
    minute: Number(values.minute),
    weekday: weekdays[values.weekday]
  };
}

function dateOrdinal(value) {
  const [year, month, day] = String(value).split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function minuteOfDay(value) {
  const [hour, minute] = String(value || "00:00").split(":").map(Number);
  return hour * 60 + minute;
}

function premiumIsActive(user, now) {
  if (user.role === "admin") return true;
  return user.plan === "premium" &&
    user.subscriptionStatus === "active" &&
    (!user.subscriptionExpiresAt || new Date(user.subscriptionExpiresAt) > now);
}

function trialIsActive(user, now) {
  return Boolean(user.trialEndsAt && new Date(user.trialEndsAt) > now);
}

function scheduledNow(reminder, clock) {
  if (!reminder.enabled || !(reminder.channels?.push || reminder.channels?.popup)) return false;
  if (Array.isArray(reminder.daysOfWeek) && !reminder.daysOfWeek.includes(clock.weekday)) return false;
  const start = minuteOfDay(reminder.startTime);
  const end = minuteOfDay(reminder.endTime);
  const now = clock.hour * 60 + clock.minute;
  const interval = Math.max(5, Math.min(10080, Number(reminder.intervalMinutes) || 60));
  const anchorDate = reminder.anchorDate || clock.date;
  const elapsed = (dateOrdinal(clock.date) - dateOrdinal(anchorDate)) * 1440 + (now - start);
  return elapsed >= 0 && now >= start && now < end && elapsed % interval === 0;
}

async function sendToUser(user, subscriptions, reminder, key) {
  try {
    await ReminderDispatch.create({ userId: user._id, localHourKey: key });
  } catch (error) {
    if (error?.code === 11000) return;
    throw error;
  }

  const payload = JSON.stringify({
    title: reminder.title || "LifeOS reminder",
    body: reminder.message || "Pause for a moment and choose your next meaningful step.",
    url: reminder.url || ("/?reminder=" + encodeURIComponent(reminder.id || "default")),
    reminderId: reminder.id || "default",
    contentType: reminder.contentType || "text",
    mediaUrl: reminder.mediaUrl || ""
  });

  await Promise.allSettled(subscriptions.map(async entry => {
    try {
      await webpush.sendNotification(entry.subscription, payload, { TTL: 300, urgency: "normal" });
      await PushSubscription.updateOne({ _id: entry._id }, { $set: { lastUsedAt: new Date() } });
    } catch (error) {
      if (error?.statusCode === 404 || error?.statusCode === 410) {
        await PushSubscription.deleteOne({ _id: entry._id });
      } else {
        console.warn("LifeOS push delivery failed:", error?.statusCode || error?.message || "unknown error");
      }
    }
  }));
}

export function startHourlyReminderScheduler() {
  const missingVapidSettings = [
    ["VAPID_PUBLIC_KEY", process.env.VAPID_PUBLIC_KEY],
    ["VAPID_PRIVATE_KEY", process.env.VAPID_PRIVATE_KEY],
    ["VAPID_SUBJECT", process.env.VAPID_SUBJECT]
  ].filter(([, value]) => !value?.trim()).map(([name]) => name);

  if (missingVapidSettings.length) {
    console.info(
      "LifeOS push scheduler not started. Configure " +
      missingVapidSettings.join(", ") +
      " to enable background push reminders."
    );
    return null;
  }

  webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);

  return cron.schedule("* * * * *", async () => {
    const now = new Date();
    try {
      const users = await User.find({ status: "approved" }).select(
        "_id role plan subscriptionStatus subscriptionExpiresAt trialEndsAt preferences"
      );

      for (const user of users) {
        const premium = premiumIsActive(user, now);
        const freeTrial = trialIsActive(user, now);
        if (!premium && !freeTrial) continue;

        const preferences = user.preferences || {};
        let clock;
        try {
          clock = zonedClock(now, preferences.timeZone || "Asia/Kolkata");
        } catch {
          continue;
        }

        const subscriptions = await PushSubscription.find({ userId: user._id }).lean();
        if (!subscriptions.length) continue;

        // Mission 365 hydration reminders are admin-only and run independently
        // of premium reminder preferences. Delivery is idempotent per user/day/time.
        if (user.role === "admin" && clock.weekday >= 1 && clock.weekday <= 6) {
          const waterTimes = ["12:30","13:30","14:30","15:30","16:30","17:30","18:30","19:30"];
          const currentTime = String(clock.hour).padStart(2, "0") + ":" + String(clock.minute).padStart(2, "0");
          if (waterTimes.includes(currentTime)) {
            const key = "mission365-water-" + clock.date + "-" + currentTime.replace(":", "");
            await sendToUser(user, subscriptions, {
              id: "mission365-water-" + currentTime.replace(":", ""),
              title: "LifeOS · Water break",
              message: "Office hydration check-in. Tap to log how much water you actually drank.",
              contentType: "text",
              url: "/?water=1&waterTime=" + encodeURIComponent(currentTime)
            }, key);
          }
        }

        if (premium) {
          for (const reminder of preferences.reminders || []) {
            if (!reminder.channels?.push || !scheduledNow(reminder, clock)) continue;
            const localMinuteKey = clock.date + "-" +
              String(clock.hour).padStart(2, "0") +
              String(clock.minute).padStart(2, "0");
            const key = String(reminder.id).slice(0, 60) + "-" + localMinuteKey;
            await sendToUser(user, subscriptions, reminder, key);
          }
        }

        // The standard hourly reset is available on both Free trial and Premium.
        if (preferences.hourlyReminders === false || clock.minute !== 0) continue;
        const start = Number.isInteger(preferences.reminderStartHour) ? preferences.reminderStartHour : 9;
        const end = Number.isInteger(preferences.reminderEndHour) ? preferences.reminderEndHour : 21;
        if (clock.hour < start || clock.hour >= end) continue;
        const key = "standard-default-" + clock.date + "-" + String(clock.hour).padStart(2, "0");
        await sendToUser(user, subscriptions, {
          id: "free-default",
          title: "LifeOS · Hourly reset",
          message: "Ek minute pause lo. Paani piyo, breathe karo, aur apna next meaningful step choose karo.",
          contentType: "text",
          mediaUrl: ""
        }, key);
      }
    } catch (error) {
      console.error("LifeOS reminder scheduler failed:", error?.message || error);
    }
  }, { timezone: "UTC" });
}