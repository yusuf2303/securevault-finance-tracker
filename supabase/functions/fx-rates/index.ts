// Keeps public.exchange_rates up to date from the free, no-key Open Access
// endpoint of ExchangeRate-API (updates once a day; attribution shown in the
// app). Called by the app on load; does nothing if today's rates are stored.

import { createClient } from "npm:@supabase/supabase-js@2"
import { corsHeaders, json } from "../_shared/http.ts"

const SOURCE = "https://open.er-api.com/v6/latest/USD"

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  // Only signed-in users can trigger a refresh
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
  })
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) {
    return json({ error: "Please sign in again." }, 401)
  }

  const today = new Date().toISOString().slice(0, 10)
  const { data: latest } = await admin
    .from("exchange_rates")
    .select("rate_date")
    .order("rate_date", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (latest && latest.rate_date >= today) {
    return json({ updated: false, rate_date: latest.rate_date })
  }

  const response = await fetch(SOURCE)
  if (!response.ok) {
    console.error(`Rates source returned ${response.status}`)
    return json({ updated: false, error: "Rates are unavailable right now." }, 502)
  }
  const body = await response.json()
  if (body.result !== "success" || typeof body.rates !== "object") {
    console.error("Unexpected rates response", body["error-type"])
    return json({ updated: false, error: "Rates are unavailable right now." }, 502)
  }

  // Store under the date the source last updated (UTC), plus today so the
  // freshness check above passes until tomorrow
  const sourceDate = new Date(body.time_last_update_unix * 1000).toISOString().slice(0, 10)
  const dates = [...new Set([sourceDate, today])]
  const rows = dates.flatMap((rate_date) =>
    Object.entries(body.rates as Record<string, number>)
      .filter(([currency, perUsd]) => /^[A-Z]{3}$/.test(currency) && perUsd > 0)
      .map(([currency, perUsd]) => ({ rate_date, currency, per_usd: perUsd }))
  )

  const { error } = await admin.from("exchange_rates").upsert(rows, { onConflict: "rate_date,currency" })
  if (error) {
    console.error(error)
    return json({ updated: false, error: "Couldn't save rates." }, 500)
  }

  // Transactions saved before their currency had a rate can be converted now
  const { data: filled } = await admin.rpc("fill_missing_base_amounts")

  return json({ updated: true, rate_date: sourceDate, currencies: rows.length / dates.length, filled })
})
