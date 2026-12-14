// Minimal client for the Gemini API free tier (Google AI Studio key).
// Plain fetch, so no extra dependency.

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

export const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite"

export class GeminiQuotaError extends Error {}
export class GeminiSetupError extends Error {}

type Part = { text: string } | { inline_data: { mime_type: string; data: string } }

export async function generateJson<T>(options: {
  system: string
  parts: Part[]
  schema: Record<string, unknown>
}): Promise<T> {
  const apiKey = Deno.env.get("GEMINI_API_KEY")
  if (!apiKey) {
    throw new GeminiSetupError("GEMINI_API_KEY is not set")
  }

  const response = await fetch(`${API_BASE}/${GEMINI_MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: options.system }] },
      contents: [{ role: "user", parts: options.parts }],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: options.schema
      }
    })
  })

  if (response.status === 429) {
    throw new GeminiQuotaError("Gemini free quota reached")
  }
  if (response.status === 400 || response.status === 401 || response.status === 403) {
    const detail = await response.text()
    console.error(`Gemini ${response.status}: ${detail}`)
    if (detail.includes("API_KEY") || detail.includes("API key")) {
      throw new GeminiSetupError("GEMINI_API_KEY is invalid")
    }
    throw new Error(`Gemini request failed (${response.status})`)
  }
  if (!response.ok) {
    console.error(`Gemini ${response.status}: ${await response.text()}`)
    throw new Error(`Gemini request failed (${response.status})`)
  }

  const body = await response.json()
  const text = body?.candidates?.[0]?.content?.parts
    ?.map((part: { text?: string }) => part.text ?? "")
    .join("")
  if (!text) {
    throw new Error("Gemini returned no answer")
  }
  return JSON.parse(text) as T
}

export function toBase64(bytes: Uint8Array) {
  let binary = ""
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}
