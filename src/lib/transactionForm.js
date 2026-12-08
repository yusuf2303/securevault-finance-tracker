import { todayISO } from "./finance"

export const emptyForm = () => ({
  type: "expense",
  category: "Other",
  name: "",
  amount: "",
  date: todayISO()
})

export function formFromTransaction(transaction) {
  return {
    type: transaction.type,
    category: transaction.category || "Other",
    name: transaction.name,
    amount: String(Math.abs(transaction.amount)),
    date: transaction.transaction_date || todayISO()
  }
}
