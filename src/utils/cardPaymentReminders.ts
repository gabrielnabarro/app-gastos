import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

const REMINDER_TIME_HOUR = 9;
const REMINDER_TIME_MINUTE = 0;
const MAX_MONTHS_AHEAD = 12;

const startOfMonth = (year: number, month: number) =>
  new Date(year, month, 1, REMINDER_TIME_HOUR, REMINDER_TIME_MINUTE, 0, 0);

export const syncCardPaymentReminders = async (
  paymentDueDays: Record<string, number>,
  isPaid: (brand: string, month: string) => boolean,
): Promise<boolean> => {
  if (Platform.OS === "web") return false;

  const settings = await Notifications.getPermissionsAsync();
  let status = settings.status;
  if (status !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
  }
  if (status !== "granted") return false;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("card-payments", {
      name: "Pago de tarjetas",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#0891B2",
    });
  }

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter(
        (item) =>
          item.content.data?.cardPaymentReminder === true,
      )
      .map((item) =>
        Notifications.cancelScheduledNotificationAsync(item.identifier),
      ),
  );

  const now = new Date();
  for (const [brand, dueDay] of Object.entries(paymentDueDays)) {
    for (let offset = 0; offset < MAX_MONTHS_AHEAD; offset += 1) {
      const monthDate = startOfMonth(now.getFullYear(), now.getMonth() + offset);
      const monthKey = `${monthDate.getFullYear()}-${String(
        monthDate.getMonth() + 1,
      ).padStart(2, "0")}`;

      if (isPaid(brand, monthKey)) continue;

      const daysInMonth = new Date(
        monthDate.getFullYear(),
        monthDate.getMonth() + 1,
        0,
      ).getDate();
      const paymentDay = Math.min(dueDay, daysInMonth);
      const paymentDate = new Date(
        monthDate.getFullYear(),
        monthDate.getMonth(),
        paymentDay,
        REMINDER_TIME_HOUR,
        REMINDER_TIME_MINUTE,
        0,
        0,
      );
      const beforeDate = new Date(paymentDate);
      beforeDate.setDate(beforeDate.getDate() - 1);

      if (beforeDate > now) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "Recordatorio de pago",
            body: `Mañana vence el pago de ${brand}.`,
            data: { cardPaymentReminder: true, brand, month: monthKey },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: beforeDate },
        });
      }

      if (paymentDate > now) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "Hoy vence el pago",
            body: `Hoy es la fecha de pago de ${brand}.`,
            data: { cardPaymentReminder: true, brand, month: monthKey },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: paymentDate },
        });
      }
    }
  }

  return true;
};
