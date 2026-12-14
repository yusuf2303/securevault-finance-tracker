import { todayISO } from "./finance"

export const emptyForm = (currency = "MYR") => ({
  type: "expense",
  currency,
  category: "Other",
  name: "",
  amount: "",
  date: todayISO()
})

export function formFromTransaction(transaction) {
  return {
    type: transaction.type,
    currency: transaction.currency || "MYR",
    category: transaction.category || "Other",
    name: transaction.name,
    amount: String(Math.abs(transaction.amount)),
    date: transaction.transaction_date || todayISO()
  }
}
