import { useRef, useState } from "react"
import { supabase } from "../supabaseClient"

const MAX_SIDE = 1600

// Shrink the photo to a JPEG the AI can read quickly (and under 5 MB)
async function toJpeg(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Couldn't read that photo."))),
      "image/jpeg",
      0.85
    )
  )
}

async function errorBody(error) {
  try {
    const body = await error.context.json()
    if (body?.error) {
      return body
    }
  } catch {
    // fall through to the generic message
  }
  return { error: "Couldn't read that receipt. You can enter it by hand.", manual: true }
}

// Photo -> private Storage -> scan-receipt Edge Function -> prefilled quick-add
export default function ReceiptScan({ userId, onScanned, onManual }) {
  const inputRef = useRef(null)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")

  async function onFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) {
      return
    }

    setError("")
    try {
      setStatus("Preparing photo...")
      const jpeg = await toJpeg(file)

      setStatus("Uploading...")
      const path = `${userId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.jpg`
      const { error: uploadError } = await supabase.storage
        .from("receipts")
        .upload(path, jpeg, { contentType: "image/jpeg" })
      if (uploadError) {
        throw uploadError
      }

      setStatus("Reading receipt...")
      const { data, error: scanError } = await supabase.functions.invoke("scan-receipt", {
        body: { path }
      })
      if (scanError) {
        // Nothing will reference this photo, so don't keep it
        await supabase.storage.from("receipts").remove([path])
        const body = await errorBody(scanError)
        setStatus("")
        if (body.manual) {
          // Open the quick-add form so the receipt can be typed in instead
          onManual(body.error)
        } else {
          setError(body.error)
        }
        return
      }

      setStatus("")
      onScanned(data)
    } catch (caught) {
      setStatus("")
      setError(caught.message || "Receipt scanning failed.")
    }
  }

  return (
    <div className="receipt-scan">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={onFile}
      />
      <button
        type="button"
        className="button-secondary wide"
        disabled={Boolean(status)}
        onClick={() => inputRef.current?.click()}
      >
        {status || "Scan a receipt"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
