import { monthKey, shiftMonth, todayISO } from "./finance.js"

function daysBetween(fromISO, toISO) {
  return Math.round((Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / 86400000)
}

function addDays(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

// Totals for one month, in the base currency
export function monthTotals(transactions, month) {
  const totals = { income: 0, expense: 0, byCategory: {} }
  for (const transaction of transactions) {
    if (transaction.base === null || monthKey(transaction.transaction_date) !== month) {
      continue
    }
    if (transaction.base > 0) {
      totals.income += transaction.base
    } else {
      const spent = -transaction.base
      totals.expense += spent
      totals.byCategory[transaction.category] = (totals.byCategory[transaction.category] || 0) + spent
    }
  }
  return totals
}

// This month vs last month: totals, top categories and the biggest change
export function monthlySummary(transactions, month) {
  const current = monthTotals(transactions, month)
  const previous = monthTotals(transactions, shiftMonth(month, -1))

  const topCategories = Object.entries(current.byCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([category, amount]) => ({
      category,
      amount,
      share: current.expense > 0 ? amount / current.expense : 0
    }))

  const categories = new Set([
    ...Object.keys(current.byCategory),
    ...Object.keys(previous.byCategory)
  ])
  let biggestChange = null
  for (const category of categories) {
    const now = current.byCategory[category] || 0
    const before = previous.byCategory[category] || 0
    const change = now - before
    if (!biggestChange || Math.abs(change) > Math.abs(biggestChange.change)) {
      biggestChange = { category, now, before, change }
    }
  }

  return {
    current,
    previous,
    expenseChange: current.expense - previous.expense,
    topCategories,
    biggestChange: biggestChange && biggestChange.change !== 0 ? biggestChange : null,
    hasPrevious: previous.income > 0 || previous.expense > 0
  }
}

// "At this pace you'll run out on [date]", from the last 30 days of activity
export function forecast(transactions, today = todayISO()) {
  const counted = transactions.filter(
    (transaction) => transaction.base !== null && transaction.transaction_date <= today
  )
  if (counted.length === 0) {
    return { status: "empty" }
  }

  const balance = counted.reduce((total, transaction) => total + transaction.base, 0)
  const firstDate = counted.reduce(
    (first, transaction) => (transaction.transaction_date < first ? transaction.transaction_date : first),
    today
  )
  const windowDays = Math.min(30, daysBetween(firstDate, today) + 1)
  if (windowDays < 7) {
    return { status: "too-early", balance, daysNeeded: 7 - windowDays }
  }

  const since = addDays(today, -(windowDays - 1))
  const recent = counted.filter((transaction) => transaction.transaction_date >= since)
  const spending = recent
    .filter((transaction) => transaction.base < 0)
    .reduce((total, transaction) => total - transaction.base, 0)
  const dailySpend = spending / windowDays

  if (balance <= 0) {
    return { status: "negative", balance, dailySpend }
  }
  if (dailySpend <= 0) {
    return { status: "no-spending", balance }
  }

  // Spending only: allowance usually arrives in lumps, so it isn't spread out
  const daysLeft = Math.floor(balance / dailySpend)
  return {
    status: "ok",
    balance,
    dailySpend,
    daysLeft,
    runOutDate: addDays(today, daysLeft)
  }
}

// Each budgeted category's spending this month. A budget carries over from
// the latest earlier month until it's changed.
export function budgetStatus(budgets, transactions, month) {
  const latest = new Map()
  for (const budget of budgets) {
    if (budget.month > month) {
      continue
    }
    const existing = latest.get(budget.category)
    if (!existing || budget.month > existing.month) {
      latest.set(budget.category, budget)
    }
  }

  const spentByCategory = monthTotals(transactions, month).byCategory

  return [...latest.values()]
    .map((budget) => {
      const limit = Number(budget.amount)
      const spent = spentByCategory[budget.category] || 0
      const ratio = limit > 0 ? spent / limit : 0
      return {
        ...budget,
        limit,
        spent,
        ratio,
        level: ratio >= 1 ? "over" : ratio >= 0.8 ? "warn" : "ok"
      }
    })
    .sort((a, b) => b.ratio - a.ratio)
}
