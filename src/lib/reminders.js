// Ride reminders as plain phone notifications (local, no server, never alarms).
// Two a day, skipped once that day's ride is done:
//   morning (8:00)  — "Day 8 is waiting: 3.1 km in Rome"
//   evening (21:00) — "Your 6-day streak ends at midnight"
// Re-planned whenever the app opens, a ride ends or the setting changes, a week ahead.
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

export const MORNING = 8;
export const EVENING = 21;
const DAYS_AHEAD = 7;
// Old single reminder (101–107) plus the new morning/evening pairs (201–214).
const OLD_IDS = [101, 102, 103, 104, 105, 106, 107];
const IDS = Array.from({ length: DAYS_AHEAD * 2 }, (_, i) => 201 + i);

// A plain notification on its own channel: normal priority, no alarm, no wake-up.
async function channel() {
  try {
    await LocalNotifications.createChannel({ id: "daily", name: "Ride reminders", description: "Morning nudge and streak reminder", importance: 3, visibility: 1 });
  } catch {}
}

export async function notificationStatus() {
  if (!Capacitor.isNativePlatform()) return "unsupported";
  return (await LocalNotifications.checkPermissions()).display;
}
export async function reminderPermission() {
  if (!Capacitor.isNativePlatform()) return "unsupported";
  const p = await LocalNotifications.checkPermissions();
  if (p.display === "granted") return "granted";
  return (await LocalNotifications.requestPermissions()).display;
}

// The coming reminder slots: [{ at: Date, kind: "morning" | "evening", today: boolean }].
export function reminderSlots(doneToday, now = new Date(), days = DAYS_AHEAD) {
  const out = [];
  for (let d = 0; d < days; d++) {
    for (const [kind, hour] of [["morning", MORNING], ["evening", EVENING]]) {
      const at = new Date(now);
      at.setDate(at.getDate() + d);
      at.setHours(hour, 0, 0, 0);
      if (at <= now) continue;
      if (d === 0 && doneToday) continue;
      out.push({ at, kind, today: d === 0 });
    }
  }
  return out;
}

// The words for one reminder. plan: { day, streak, routeName, city, km, doneToday }
export function reminderText(slot, plan) {
  const s = plan.streak || 0;
  if (slot.kind === "morning") {
    if (slot.today && plan.city)
      return { title: `Day ${plan.day} is waiting`, body: `${plan.km} in ${plan.city} — ${plan.routeName}. One lap at a time.` };
    return { title: "A new road is waiting", body: "Today’s route is somewhere new in the world. Ready when you are." };
  }
  if (slot.today) {
    if (s > 0) return { title: `Your ${s}-day streak ends at midnight`, body: `Ride Day ${plan.day}${plan.city ? ` in ${plan.city}` : ""} to keep it going.` };
    return { title: `Day ${plan.day} is still waiting`, body: "There’s still time to ride today’s route." };
  }
  return { title: "Don’t lose your streak", body: "Today’s ride is still waiting — your streak resets at midnight." };
}

export async function scheduleReminders(plan) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: [...OLD_IDS, ...IDS].map((id) => ({ id })) });
    if (!plan.on) return;
    if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
    await channel();
    const notifications = reminderSlots(plan.doneToday).map((slot, i) => ({
      id: IDS[i],
      ...reminderText(slot, plan),
      schedule: { at: slot.at },
      isExactNotification: false, // plain notification: never ask for the "Alarms & reminders" permission
      channelId: "daily",
      smallIcon: "ic_stat_wanderlap",
      iconColor: "#5AB0FF",
    }));
    await LocalNotifications.schedule({ notifications });
  } catch (e) {
    console.warn("Reminder scheduling failed", e);
  }
}
