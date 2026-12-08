import { createContext, useContext } from "react"

export const DEFAULT_PROFILE = {
  base_currency: "MYR",
  home_currency: null,
  monthly_income: null,
  onboarded_at: null
}

export const ProfileContext = createContext({
  profile: DEFAULT_PROFILE,
  saveProfile: async () => ({ error: null })
})

export function useProfile() {
  return useContext(ProfileContext)
}

// The currencies to offer first: base, home, then USD and MYR
export function preferredCurrencies(profile) {
  return [...new Set([profile.base_currency, profile.home_currency, "MYR", "USD"].filter(Boolean))]
}
