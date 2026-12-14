import { useCallback, useEffect, useState } from "react"
import { supabase } from "../supabaseClient"

export function useBudgets(session) {
  const [budgets, setBudgets] = useState([])

  const reload = useCallback(async () => {
    const { data, error } = await supabase.from("budgets").select("id, category, amount, month")
    if (!error) {
      setBudgets(data)
    }
  }, [])

  useEffect(() => {
    if (session) {
      // Loading from Supabase is the external system this effect syncs with
      // eslint-disable-next-line react-hooks/set-state-in-effect
      reload()
    }
  }, [session, reload])

  return { budgets, reload }
}
