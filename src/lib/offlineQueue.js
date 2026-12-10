// Transactions added while offline wait here (IndexedDB) and are sent when
// the connection is back. Each has an id made on the phone, so sending the
// same one twice can never create a duplicate.
import { createStore, del, get, set } from "idb-keyval"
import { supabase } from "../supabaseClient"

const store = createStore("securevault", "offline")

function queueKey(userId) {
  return `pending-transactions:${userId}`
}

function cacheKey(userId) {
  return `transactions-cache:${userId}`
}

export function isNetworkError(error) {
  if (!navigator.onLine) {
    return true
  }
  const message = String(error?.message || error || "")
  return /failed to fetch|networkerror|load failed|network request failed/i.test(message)
}

export async function getPending(userId) {
  return (await get(queueKey(userId), store)) || []
}

export async function enqueue(userId, row) {
  const pending = await getPending(userId)
  await set(queueKey(userId), [...pending.filter((item) => item.id !== row.id), row], store)
}

// Sends everything queued. Returns how many were sent.
export async function flushQueue(userId) {
  const pending = await getPending(userId)
  if (pending.length === 0 || !navigator.onLine) {
    return 0
  }

  let sent = 0
  const remaining = []
  for (const row of pending) {
    const { error } = await supabase
      .from("transactions")
      .upsert(row, { onConflict: "id", ignoreDuplicates: true })
    if (!error) {
      sent += 1
    } else if (isNetworkError(error)) {
      remaining.push(row)
    } else {
      // Rejected by the server (e.g. invalid data): drop it rather than retry forever
      console.error("Couldn't sync a transaction", error)
    }
  }

  if (remaining.length) {
    await set(queueKey(userId), remaining, store)
  } else {
    await del(queueKey(userId), store)
  }
  return sent
}

// Last loaded list, so the app still shows something offline
export async function saveCachedTransactions(userId, rows) {
  await set(cacheKey(userId), rows, store)
}

export async function loadCachedTransactions(userId) {
  return (await get(cacheKey(userId), store)) || null
}

export async function clearOfflineData(userId) {
  await del(queueKey(userId), store)
  await del(cacheKey(userId), store)
}
