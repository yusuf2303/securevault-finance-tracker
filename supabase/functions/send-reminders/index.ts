// Web Push reminders to log spending and keep savings streaks going.
//
// - POST with header x-cron-secret: called hourly by pg_cron. Sends a reminder
//   to each user whose chosen hour (in their own time zone) is now. If they
//   have a savings streak that isn't done today, the reminder is about that.
//   Users with reminders on also get a "streak ends at midnight" push at 8 PM
//   local time when a streak of 2+ days isn't done yet.
// - POST with a user's Authorization header and {"action":"public-key"}:
//   returns the public VAPID key the browser needs to subscribe.
//
// The VAPID key pair is made on first use and kept in Supabase Vault.

import { createClient } from "npm:@supabase/supabase-js@2"
import webpush from "npm:web-push@3.6.7"
import { corsHeaders, json } from "../_shared/http.ts"

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)
const CONTACT = Deno.env.get("REMINDER_CONTACT") ?? "https://securevault-finance-tracker.vercel.app"

type Keys = { publicKey: string; privateKey: string }
let cachedKeys: Keys | null = null

async function getKeys(): Promise<Keys> {
  if (cachedKeys) return cachedKeys
  const { data, error } = await admin.rpc("get_push_keys")
  if (error) throw error
  const row = Array.isArray(data) ? data[0] : data
  if (row?.public_key && row?.private_key) {
    cachedKeys = { publicKey: row.public_key, privateKey: row.private_key }
    return cachedKeys
  }
  const fresh = webpush.generateVAPIDKeys()
  const { error: saveError } = await admin.rpc("save_push_keys", {
    new_public_key: fresh.publicKey,
    new_private_key: fresh.privateKey
  })
  if (saveError) throw saveError
  // Read back: if two requests raced, the first saved pair wins
  cachedKeys = null
  const { data: again } = await admin.rpc("get_push_keys")
  const saved = Array.isArray(again) ? again[0] : again
  cachedKeys = { publicKey: saved.public_key, privateKey: saved.private_key }
  return cachedKeys
}

function localParts(timeZone: string, now: Date) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      hourCycle: "h23",
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(now)
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ""
    return {
      hour: Number(get("hour")),
      weekday: get("weekday"),
      date: `${get("year")}-${get("month")}-${get("day")}`
    }
  } catch {
    return null // unknown time zone
  }
}

const STREAK_RISK_HOUR = 20

function previousDay(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
}

type Streak = { user_id: string; current_streak: number; last_active_date: string | null }

type Profile = {
  id: string
  reminder_frequency: "daily" | "weekly"
  reminder_hour: number
  timezone: string
  last_reminded_at: string | null
}

async function sendDue() {
  const keys = await getKeys()
  webpush.setVapidDetails(CONTACT, keys.publicKey, keys.privateKey)

  const now = new Date()
  const { data: profiles, error } = await admin
    .from("profiles")
    .select("id, reminder_frequency, reminder_hour, timezone, last_reminded_at")
    .neq("reminder_frequency", "off")
  if (error) throw error

  const ids = (profiles ?? []).map((profile) => profile.id)
  const streaks = new Map<string, Streak>()
  if (ids.length > 0) {
    const { data: rows } = await admin
      .from("streak_state")
      .select("user_id, current_streak, last_active_date")
      .in("user_id", ids)
    for (const row of (rows ?? []) as Streak[]) streaks.set(row.user_id, row)
  }

  let sent = 0
  for (const profile of (profiles ?? []) as Profile[]) {
    const local = localParts(profile.timezone, now)
    if (!local) continue

    // A streak that was kept yesterday but not yet today
    const streak = streaks.get(profile.id)
    const streakPending =
      !!streak &&
      streak.current_streak > 0 &&
      streak.last_active_date === previousDay(local.date)

    const reminderDue =
      local.hour === profile.reminder_hour &&
      (profile.reminder_frequency !== "weekly" || local.weekday === "Sun") &&
      !(profile.last_reminded_at && now.getTime() - Date.parse(profile.last_reminded_at) < 20 * 3600_000)
    const streakAtRisk =
      local.hour === STREAK_RISK_HOUR &&
      profile.reminder_hour !== STREAK_RISK_HOUR &&
      streakPending &&
      streak!.current_streak >= 2

    if (!reminderDue && !streakAtRisk) continue

    let body = "Got a minute? Log today's spending so your budget stays accurate."
    let url = "/?add=1"
    if (streakAtRisk && !reminderDue) {
      body = `🔥 Your ${streak!.current_streak}-day streak ends at midnight. Save a little or answer today's money tip to keep it.`
      url = "/?tab=streaks"
    } else if (streakPending) {
      body = `🔥 Keep your ${streak!.current_streak}-day streak going: save a little or try today's challenge.`
      url = "/?tab=streaks"
    } else if (profile.reminder_frequency === "daily") {
      // No nagging if they already logged something today
      const { count } = await admin
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", profile.id)
        .gte("created_at", new Date(now.getTime() - 12 * 3600_000).toISOString())
      if ((count ?? 0) > 0) continue
    } else {
      body = "Weekly check-in: add anything you missed this week and see how your budget is doing."
    }

    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", profile.id)
    if (!subs || subs.length === 0) continue

    const payload = JSON.stringify({ title: "SecureVault", body, url })
    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          { TTL: 6 * 3600, urgency: "normal" }
        )
        sent++
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          // The browser dropped this subscription
          await admin.from("push_subscriptions").delete().eq("id", sub.id)
        } else {
          console.error("push failed", status)
        }
      }
    }
    // The 8 PM streak push doesn't count, so it never blocks tomorrow's reminder
    if (reminderDue) {
      await admin.from("profiles").update({ last_reminded_at: now.toISOString() }).eq("id", profile.id)
    }
  }
  return sent
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405)
  }

  const cronSecret = req.headers.get("x-cron-secret")
  if (cronSecret) {
    const { data: ok } = await admin.rpc("reminder_secret_matches", { candidate: cronSecret })
    if (ok !== true) return json({ error: "Forbidden" }, 403)
    try {
      return json({ sent: await sendDue() })
    } catch (error) {
      console.error("send-reminders failed", error)
      return json({ error: "failed" }, 500)
    }
  }

  // Otherwise this must be a signed-in user asking for the public key
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
  })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return json({ error: "Please sign in again." }, 401)
  }
  try {
    const { publicKey } = await getKeys()
    return json({ publicKey })
  } catch (error) {
    console.error("key setup failed", error)
    return json({ error: "Reminders aren't set up yet. Try again later." }, 500)
  }
})
