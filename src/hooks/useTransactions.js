import { useCallback, useEffect, useState } from "react"
import { supabase } from "../supabaseClient"
import { TRANSACTION_COLUMNS, compareTransactions, toDisplayTransaction } from "../lib/finance"
import {
  flushQueue,
  getPending,
  isNetworkError,
  loadCachedTransactions,
  saveCachedTransactions
} from "../lib/offlineQueue"

function withPending(rows, pending) {
  const ids = new Set(rows.map((row) => row.id))
  const waiting = pending
    .filter((row) => !ids.has(row.id))
    .map((row) => ({ ...toDisplayTransaction(row), pending: true }))
  return [...waiting, ...rows.map(toDisplayTransaction)].sort(compareTransactions)
}

export function useTransactions(session) {
  const userId = session?.user?.id
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [offline, setOffline] = useState(!navigator.onLine)

  const reload = useCallback(async () => {
    if (!userId) {
      return
    }
    setLoading(true)
    setError("")

    // Send anything added offline first, so it's included below
    await flushQueue(userId).catch(() => 0)

    const { data, error } = await supabase
      .from("transactions")
      .select(TRANSACTION_COLUMNS)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })

    const pending = await getPending(userId)

    if (error) {
      if (isNetworkError(error)) {
        const cached = (await loadCachedTransactions(userId)) || []
        setTransactions(withPending(cached, pending))
        setOffline(true)
      } else {
        setError(error.message)
      }
    } else {
      saveCachedTransactions(userId, data).catch(() => {})
      setTransactions(withPending(data, pending))
      setOffline(false)
    }

    setLoading(false)
  }, [userId])

  useEffect(() => {
    if (!userId) {
      return
    }
    // Loading from Supabase is the external system this effect syncs with
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload()

    const goOnline = () => reload()
    const goOffline = () => setOffline(true)
    window.addEventListener("online", goOnline)
    window.addEventListener("offline", goOffline)
    return () => {
      window.removeEventListener("online", goOnline)
      window.removeEventListener("offline", goOffline)
    }
  }, [userId, reload])

  // Put a saved row (insert or update) into the list in the right place
  const upsertLocal = useCallback((row, { pending = false } = {}) => {
    const saved = { ...toDisplayTransaction(row), pending }
    setTransactions((current) =>
      [...current.filter((transaction) => transaction.id !== saved.id), saved].sort(
        compareTransactions
      )
    )
  }, [])

  const removeLocal = useCallback((id) => {
    setTransactions((current) => current.filter((transaction) => transaction.id !== id))
  }, [])

  return { transactions, loading, error, setError, reload, upsertLocal, removeLocal, offline }
}
