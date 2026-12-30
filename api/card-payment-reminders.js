const { createClient } = require("@supabase/supabase-js");
const webPush = require("web-push");

const VAPID_SUBJECT =
  process.env.VAPID_SUBJECT || "mailto:admin@example.com";

module.exports = async function handler(request, response) {
  if (request.method !== "POST") {
    return response.status(405).json({ error: "Method not allowed" });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return response.status(500).json({ error: "Cron secret is not configured" });
  }

  if (request.headers.authorization !== `Bearer ${cronSecret}`) {
    return response.status(401).json({ error: "Unauthorized" });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return response.status(500).json({ error: "Missing Supabase configuration" });
  }
  if (!vapidPublicKey || !vapidPrivateKey) {
    return response.status(500).json({ error: "Missing VAPID configuration" });
  }

  webPush.setVapidDetails(VAPID_SUBJECT, vapidPublicKey, vapidPrivateKey);

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const now = new Date();
  const argentinaNow = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const dateParts = Object.fromEntries(
    argentinaNow.map((part) => [part.type, part.value]),
  );
  const year = Number(dateParts.year);
  const month = Number(dateParts.month);
  const day = Number(dateParts.day);
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const daysInMonth = new Date(year, month, 0).getDate();

  const [cardsResult, subscriptionsResult] = await Promise.all([
    supabase
      .from("card_types")
      .select("user_id,name,payment_due_day")
      .not("payment_due_day", "is", null),
    supabase
      .from("push_subscriptions")
      .select("user_id,endpoint,p256dh,auth"),
  ]);

  if (cardsResult.error) {
    return response.status(500).json({ error: cardsResult.error.message });
  }
  if (subscriptionsResult.error) {
    return response.status(500).json({ error: subscriptionsResult.error.message });
  }

  const subscriptionsByUser = new Map();
  for (const subscription of subscriptionsResult.data || []) {
    const items = subscriptionsByUser.get(subscription.user_id) || [];
    items.push(subscription);
    subscriptionsByUser.set(subscription.user_id, items);
  }

  let sent = 0;
  const expiredEndpoints = [];

  for (const card of cardsResult.data || []) {
    const dueDay = Math.min(card.payment_due_day, daysInMonth);
    let kind = null;
    if (day === dueDay - 1) kind = "before";
    else if (day === dueDay) kind = "due";
    if (!kind) continue;

    const { data: paidRows } = await supabase
      .from("card_statement_payments")
      .select("paid")
      .eq("user_id", card.user_id)
      .eq("card_type", card.name)
      .eq("month", monthKey)
      .limit(1);

    if (paidRows?.[0]?.paid) continue;

    const { data: existingLog } = await supabase
      .from("card_payment_reminder_log")
      .select("id")
      .eq("user_id", card.user_id)
      .eq("card_type", card.name)
      .eq("month", monthKey)
      .eq("kind", kind)
      .limit(1);

    if (existingLog?.length) continue;

    const subscriptions = subscriptionsByUser.get(card.user_id) || [];
    for (const subscription of subscriptions) {
      try {
        await webPush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: {
              p256dh: subscription.p256dh,
              auth: subscription.auth,
            },
          },
          JSON.stringify({
            title: kind === "before" ? "Recordatorio de pago" : "Hoy vence el pago",
            body:
              kind === "before"
                ? `Mañana vence el pago de ${card.name}.`
                : `Hoy es la fecha de pago de ${card.name}.`,
          }),
        );
        sent += 1;
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          expiredEndpoints.push(subscription.endpoint);
        }
      }
    }

    if (subscriptions.length > 0) {
      await supabase.from("card_payment_reminder_log").upsert(
        {
          user_id: card.user_id,
          card_type: card.name,
          month: monthKey,
          kind,
          sent_at: now.toISOString(),
        },
        { onConflict: "user_id,card_type,month,kind" },
      );
    }
  }

  if (expiredEndpoints.length > 0) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .in("endpoint", expiredEndpoints);
  }

  return response.status(200).json({ sent });
};
