import { useCallback, useEffect, useState } from "react"
import { supabase } from "../supabaseClient"
import { DEFAULT_PROFILE } from "../lib/profileContext"

const PROFILE_COLUMNS = "base_currency, home_currency, monthly_income, onboarded_at"

export function useProfileData(session, onBaseCurrencyChanged) {
  const [profile, setProfile] = useState(DEFAULT_PROFILE)
  const userId = session?.user?.id

  useEffect(() => {
    if (!userId) {
      return
    }

    let cancelled = false

    async function load() {
      const { data } = await supabase
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("id", userId)
        .maybeSingle()

      if (cancelled) {
        return
      }
      if (data) {
        setProfile(data)
      } else {
        // Accounts made before profiles existed get one now
        const { data: created } = await supabase
          .from("profiles")
          .insert({ id: userId })
          .select(PROFILE_COLUMNS)
          .single()
        if (created && !cancelled) {
          setProfile(created)
        }
      }

      // Refresh today's exchange rates (the function skips if already fresh)
      supabase.functions.invoke("fx-rates", { body: {} }).catch(() => {})
    }

    load()
    return () => {
      cancelled = true
    }
  }, [userId])

  const saveProfile = useCallback(
    async (changes) => {
      const { data, error } = await supabase
        .from("profiles")
        .update(changes)
        .eq("id", userId)
        .select(PROFILE_COLUMNS)
        .single()

      if (error) {
        return { error }
      }

      const baseChanged = data.base_currency !== profile.base_currency
      setProfile(data)

      if (baseChanged) {
        const { error: recalcError } = await supabase.rpc("recalculate_my_base_amounts")
        if (recalcError) {
          return { error: recalcError }
        }
        onBaseCurrencyChanged?.()
      }
      return { error: null }
    },
    [userId, profile.base_currency, onBaseCurrencyChanged]
  )

  return { profile, saveProfile }
}
