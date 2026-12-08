// Reads a receipt photo the user uploaded to the private `receipts` bucket and
// returns the merchant, total, date and a suggested category, using the Gemini
// free tier. The API key stays here as a Supabase secret.

import { createClient } from "npm:@supabase/supabase-js@2"
import { corsHeaders, json } from "../_shared/http.ts"
import { GeminiQuotaError, GeminiSetupError, generateJson, toBase64 } from "../_shared/gemini.ts"

const CATEGORIES = [
  "Food", "Groceries", "Transport", "Rent", "Tuition", "Bills",
  "Subscriptions", "Entertainment", "Allowance", "Remittance", "Salary", "Other"
]

const DAILY_LIMIT = Number(Deno.env.get("RECEIPT_SCANS_PER_DAY") ?? "5")
const SUPPORTED_TYPES = ["image/jpeg", "image/png", "image/webp"]

// Gemini's schema format (OpenAPI subset)
const RECEIPT_SCHEMA = {
  type: "OBJECT",
  properties: {
    is_receipt: { type: "BOOLEAN" },
    merchant: { type: "STRING", nullable: true },
    total: { type: "NUMBER", nullable: true },
    currency: { type: "STRING", nullable: true },
    date: { type: "STRING", nullable: true },
    category: { type: "STRING", enum: CATEGORIES }
  },
  required: ["is_receipt", "merchant", "total", "currency", "date", "category"]
}

const SYSTEM =
  "You read photos of receipts and invoices for a student budgeting app in Malaysia. " +
  "Return the merchant name, the final total actually paid (after tax, service charge and discounts), " +
  "the ISO 4217 currency code (use MYR when the receipt shows RM or no currency), " +
  "the purchase date as YYYY-MM-DD (Malaysian receipts write dates day first), " +
  "and the best-fitting category from the allowed list. Use null for anything you can't read. " +
  "Set is_receipt to false if the image is not a receipt or invoice."

type Receipt = {
  is_receipt: boolean
  merchant: string | null
  total: number | null
  currency: string | null
  date: string | null
  category: string
}

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405)
  }

  // Act as the signed-in user, so Storage RLS decides which files are readable
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
  })

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return json({ error: "Please sign in again." }, 401)
  }

  const { path } = await req.json().catch(() => ({ path: null }))
  if (typeof path !== "string" || !path.startsWith(`${user.id}/`) || path.includes("..")) {
    return json({ error: "Unknown receipt." }, 400)
  }

  const { data: blob, error: downloadError } = await supabase.storage.from("receipts").download(path)
  if (downloadError || !blob) {
    return json({ error: "Couldn't read that photo." }, 404)
  }
  const mediaType = blob.type || "image/jpeg"
  if (!SUPPORTED_TYPES.includes(mediaType)) {
    return json({ error: "Please use a JPEG, PNG or WebP photo." }, 415)
  }

  const { data: left, error: quotaError } = await admin.rpc("consume_ai_quota", {
    p_user: user.id,
    p_feature: "receipt",
    p_limit: DAILY_LIMIT
  })
  if (quotaError) {
    console.error(quotaError)
    return json({ error: "Receipt scanning isn't available right now.", manual: true }, 503)
  }
  if (left < 0) {
    return json({
      error: `You've used your ${DAILY_LIMIT} free receipt scans for today. You can still enter this one by hand.`,
      manual: true,
      limit_reached: true
    }, 429)
  }

  try {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const result = await generateJson<Receipt>({
      system: SYSTEM,
      schema: RECEIPT_SCHEMA,
      parts: [
        { inline_data: { mime_type: mediaType, data: toBase64(bytes) } },
        { text: "Extract the details from this receipt." }
      ]
    })

    if (!result.is_receipt) {
      return json({ error: "That doesn't look like a receipt. You can enter it by hand.", manual: true }, 422)
    }

    const date = result.date && /^\d{4}-\d{2}-\d{2}$/.test(result.date) ? result.date : null
    const total = typeof result.total === "number" && result.total > 0 ? result.total : null

    return json({ ...result, date, total, path, scans_left: left })
  } catch (error) {
    // The scan didn't happen, so it shouldn't count against the user
    await admin.rpc("refund_ai_quota", { p_user: user.id, p_feature: "receipt" })

    if (error instanceof GeminiQuotaError) {
      return json({
        error: "Receipt scanning has hit today's free limit for everyone. You can enter this one by hand.",
        manual: true,
        limit_reached: true
      }, 429)
    }
    if (error instanceof GeminiSetupError) {
      console.error(error.message)
      return json({ error: "Receipt scanning isn't set up yet. You can enter this one by hand.", manual: true }, 503)
    }
    console.error(error)
    return json({ error: "Couldn't read that receipt. You can enter it by hand.", manual: true }, 502)
  }
})
