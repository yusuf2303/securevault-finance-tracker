// Permanently deletes the signed-in user's account. Receipt photos are removed
// from Storage first; every table row goes with the auth user through
// "on delete cascade" foreign keys.

import { createClient } from "npm:@supabase/supabase-js@2"
import { corsHeaders, json } from "../_shared/http.ts"

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)

async function removeReceipts(userId: string) {
  const bucket = admin.storage.from("receipts")
  // Each pass lists what's left, so keep going until the folder is empty
  for (let pass = 0; pass < 50; pass++) {
    const { data, error } = await bucket.list(userId, { limit: 100 })
    if (error) throw error
    if (!data || data.length === 0) return
    const paths = data.map((file) => `${userId}/${file.name}`)
    const { error: removeError } = await bucket.remove(paths)
    if (removeError) throw removeError
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405)
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
  })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return json({ error: "Please sign in again." }, 401)
  }

  const { confirm } = await req.json().catch(() => ({ confirm: null }))
  if (confirm !== "DELETE") {
    return json({ error: 'Type DELETE to confirm.' }, 400)
  }

  try {
    await removeReceipts(user.id)
  } catch (error) {
    console.error("receipt cleanup failed", error)
    return json({ error: "Couldn't remove your receipt photos. Nothing was deleted; try again." }, 500)
  }

  const { error } = await admin.auth.admin.deleteUser(user.id)
  if (error) {
    console.error("deleteUser failed", error)
    return json({ error: "Couldn't delete your account. Try again in a minute." }, 500)
  }

  return json({ deleted: true })
})
