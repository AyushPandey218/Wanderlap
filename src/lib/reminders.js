// Daily ride reminder as a phone notification (local, no server).
// Re-planned whenever the app opens, a ride ends or the setting changes: the next
// reminder names today's route; the following days get a general nudge.
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

const IDS = [101, 102, 103, 104, 105, 106, 107];

// A plain notification on its own quiet channel: normal priority, no alarm, no wake-up.
async function channel() {
  try {
    await LocalNotifications.createChannel({ id: "daily", name: "Daily reminder", description: "One nudge a day to ride", importance: 3, visibility: 1 });
  } catch {}
}

export async function reminderPermission() {
  if (!Capacitor.isNativePlatform()) return "unsupported";
  const p = await LocalNotifications.checkPermissions();
  if (p.display === "granted") return "granted";
  return (await LocalNotifications.requestPermissions()).display;
}

export function nextTimes(time, doneToday, now = new Date(), count = 7) {
  const [h, m] = time.split(":").map(Number);
  const out = [];
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (d <= now || doneToday) d.setDate(d.getDate() + 1);
  for (let i = 0; i < count; i++) {
    out.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

// plan: { on, time: "19:00", day, routeName, city, km, doneToday }
export async function scheduleReminders(plan) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: IDS.map((id) => ({ id })) });
    if (!plan.on) return;
    if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
    await channel();
    const times = nextTimes(plan.time, plan.doneToday);
    const notifications = times.map((at, i) => ({
      id: IDS[i],
      title: i === 0 && !plan.doneToday ? `Day ${plan.day} is waiting` : "Time for today’s lap",
      body: i === 0 && !plan.doneToday && plan.city
        ? `${plan.km} in ${plan.city} — ${plan.routeName}. Keep your streak going.`
        : "A new route is ready somewhere in the world. One lap at a time.",
      schedule: { at },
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
