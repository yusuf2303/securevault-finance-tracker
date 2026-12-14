import { useEffect, useState } from "react"
import { supabase } from "../supabaseClient"

// needsMfa is true when the account has two-factor login on but this session
// hasn't passed the code step yet.
export function useSession() {
  const [session, setSession] = useState(null)
  const [needsMfa, setNeedsMfa] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function update(nextSession) {
      let mfa = false
      if (nextSession) {
        try {
          const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
          mfa = data?.nextLevel === "aal2" && data?.currentLevel !== "aal2"
        } catch {
          // If the check fails, the database still enforces 2FA for accounts that use it
        }
      }
      if (!cancelled) {
        setSession(nextSession)
        setNeedsMfa(mfa)
        setLoading(false)
      }
    }

    supabase.auth.getSession().then(({ data: { session } }) => update(session))

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      // Run outside the auth callback, as Supabase recommends
      setTimeout(() => update(session), 0)
    })

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [])

  return { session, loading, needsMfa }
}
