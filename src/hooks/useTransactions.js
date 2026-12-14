import { useCallback, useEffect, useState } from "react"
import { supabase } from "../supabaseClient"
import { TRANSACTION_COLUMNS, compareTransactions, toDisplayTransaction } from "../lib/finance"

export function useTransactions(session) {
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const reload = useCallback(async () => {
    setLoading(true)
    setError("")

    const { data, error } = await supabase
      .from("transactions")
      .select(TRANSACTION_COLUMNS)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })

    if (error) {
      setError(error.message)
    } else {
      setTransactions(data.map(toDisplayTransaction))
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    if (session) {
      // Loading from Supabase is the external system this effect syncs with
      // eslint-disable-next-line react-hooks/set-state-in-effect
      reload()
    }
  }, [session, reload])

  // Put a saved row (insert or update) into the list in the right place
  const upsertLocal = useCallback((row) => {
    const saved = toDisplayTransaction(row)
    setTransactions((current) =>
      [...current.filter((transaction) => transaction.id !== saved.id), saved].sort(
        compareTransactions
      )
    )
  }, [])

  const removeLocal = useCallback((id) => {
    setTransactions((current) => current.filter((transaction) => transaction.id !== id))
  }, [])

  return { transactions, loading, error, setError, reload, upsertLocal, removeLocal }
}
