// Content and helpers for the Streaks tab. Everything here is static, so the
// daily challenge and tip question cost nothing to run (no AI calls).

export const CHALLENGES = [
  { id: "save-5", text: "Put RM 5 into a savings goal today.", save: 5 },
  { id: "no-spend", text: "Have a no-spend day: buy nothing that isn't essential." },
  { id: "log-all", text: "Log every expense you make today, even the small ones." },
  { id: "skip-drink", text: "Skip one takeaway drink and save what it would have cost.", save: 8 },
  { id: "cook-home", text: "Cook or eat in instead of ordering food delivery.", save: 15 },
  { id: "save-coins", text: "Move your loose change (or RM 2) into savings.", save: 2 },
  { id: "unsubscribe", text: "Cancel or pause one subscription you barely use." },
  { id: "check-budget", text: "Open Budgets and check how this month is going." },
  { id: "compare-price", text: "Before buying something, compare its price in two places." },
  { id: "walk", text: "Walk or take the bus for one trip you'd normally Grab.", save: 10 },
  { id: "save-10", text: "Put RM 10 into a savings goal today.", save: 10 },
  { id: "list-before-shop", text: "Write a list before you shop, and stick to it." },
  { id: "water", text: "Carry a water bottle instead of buying drinks today.", save: 3 },
  { id: "sell-one", text: "List one thing you no longer use for sale." },
  { id: "student-deal", text: "Find one student discount for something you already buy." },
  { id: "wait-24h", text: "Wanted to buy something non-essential? Wait 24 hours first." },
  { id: "review-week", text: "Look at last week's spending and spot one thing to cut." },
  { id: "save-round", text: "Round up today's biggest purchase and save the difference.", save: 1 },
  { id: "pack-lunch", text: "Pack your own lunch for campus or work.", save: 12 },
  { id: "free-fun", text: "Plan something fun that costs nothing this week." },
  { id: "goal-check", text: "Check your goals and decide what to save for next." },
  { id: "fx-check", text: "Check today's rate before sending or converting money home." },
  { id: "save-20", text: "Put RM 20 into a savings goal today.", save: 20 },
  { id: "no-impulse", text: "Remove one shopping app from your home screen." },
  { id: "share-ride", text: "Share a ride or split a cost with a friend.", save: 5 },
  { id: "bills", text: "Check that no bill or rent payment is due this week." },
  { id: "library", text: "Borrow instead of buying: a book, a tool, or notes.", save: 10 },
  { id: "snack", text: "Bring a snack from home instead of buying one.", save: 4 },
  { id: "emergency", text: "Add something, even RM 1, to an emergency fund.", save: 1 },
  { id: "thank-you", text: "Write down one thing your savings will let you do." }
]

export const TIPS = [
  { q: "What is an emergency fund for?", options: ["Holidays", "Unexpected costs like medical bills", "Shopping sales"], answer: 1, why: "It covers surprises so you don't need to borrow." },
  { q: "A common starting target for an emergency fund is…", options: ["1 week of costs", "3 months of costs", "5 years of costs"], answer: 1, why: "Three months of living costs is a widely used first target." },
  { q: "Paying yourself first means…", options: ["Saving before you spend", "Buying a treat each payday", "Paying bills late"], answer: 0, why: "Move savings out as soon as money arrives, then spend what's left." },
  { q: "Which usually costs more over a month?", options: ["One RM 15 meal", "A RM 6 drink every weekday"], answer: 1, why: "About 22 drinks at RM 6 is over RM 130." },
  { q: "The 50/30/20 rule splits income into…", options: ["Needs, wants, savings", "Rent, food, fun", "Tax, rent, savings"], answer: 0, why: "50% needs, 30% wants, 20% savings is a simple starting split." },
  { q: "When sending money abroad, what matters besides the fee?", options: ["The app's colour", "The exchange rate", "The time of day"], answer: 1, why: "A poor rate can cost more than the fee itself." },
  { q: "A subscription you forgot about is…", options: ["Free", "A silent monthly cost", "Always cancellable later"], answer: 1, why: "Small monthly charges add up across a year." },
  { q: "Saving RM 5 a day for a year gives about…", options: ["RM 365", "RM 1,825", "RM 5,000"], answer: 1, why: "5 × 365 = RM 1,825." },
  { q: "Buy now, pay later plans are…", options: ["Free money", "Debt you must repay", "A kind of savings"], answer: 1, why: "Missed payments can bring fees, so treat them like any loan." },
  { q: "Best time to set a budget is…", options: ["Start of the month", "After the money is gone", "Only once a year"], answer: 0, why: "Planning before you spend makes it easier to stick to." },
  { q: "A 'want' is something…", options: ["You need to live", "Nice to have, but you could skip", "Required by law"], answer: 1, why: "Separating needs from wants shows where you can cut." },
  { q: "If you can't afford it twice, you…", options: ["Probably can't afford it", "Should buy two", "Should use credit"], answer: 0, why: "A simple check against impulse buys." },
  { q: "Tracking expenses helps you mostly by…", options: ["Showing where money really goes", "Earning interest", "Raising your income"], answer: 0, why: "You can't fix what you can't see." },
  { q: "Interest on savings means…", options: ["The bank pays you", "You pay the bank", "Nothing changes"], answer: 0, why: "Savings accounts and fixed deposits pay you interest." },
  { q: "Credit card interest in Malaysia is commonly around…", options: ["1% a year", "15–18% a year", "0%"], answer: 1, why: "Unpaid balances get expensive fast, so pay in full." },
  { q: "A sinking fund is…", options: ["Money set aside for a known future cost", "A failing investment", "A loan"], answer: 0, why: "Like saving monthly for next semester's fees." },
  { q: "Which helps you spend less on food?", options: ["Shopping hungry", "Meal planning", "Delivery apps"], answer: 1, why: "A plan cuts waste and impulse orders." },
  { q: "Lifestyle creep means…", options: ["Spending rises as income rises", "Prices fall", "Saving gets easier"], answer: 0, why: "Keep saving a share of every raise." },
  { q: "A good savings goal is…", options: ["Vague", "Specific with an amount and date", "Secret even from you"], answer: 1, why: "\"RM 2,000 for a flight home by June\" is easier to hit." },
  { q: "Cash or card: which makes people spend less on average?", options: ["Cash", "Card"], answer: 0, why: "Handing over cash feels more real, so many spend less." },
  { q: "Before signing a phone contract, check…", options: ["Total cost over the full term", "Only the first month", "The phone colour"], answer: 0, why: "Low first months can hide a high total." },
  { q: "Automatic transfers to savings…", options: ["Make saving a habit", "Are risky", "Cost a lot"], answer: 0, why: "You save without having to decide each time." },
  { q: "Splitting a big goal into small steps…", options: ["Makes it feel reachable", "Makes it slower", "Doesn't matter"], answer: 0, why: "RM 10 a day sounds easier than RM 3,650 a year." },
  { q: "If a deal ends 'today only', you should…", options: ["Buy fast", "Ask if you needed it anyway", "Buy two"], answer: 1, why: "Urgency is a sales trick." },
  { q: "Your daily streak should reward…", options: ["Big amounts only", "Showing up consistently"], answer: 1, why: "Small, regular saves beat rare big ones." },
  { q: "Student ID can often get you…", options: ["Discounts on transport and software", "Free rent", "Nothing"], answer: 0, why: "Always ask if there's a student price." },
  { q: "What should you do with a windfall like a gift?", options: ["Spend it all", "Save part of it first", "Hide it"], answer: 1, why: "Even saving half gives your goals a boost." },
  { q: "Fixed costs are…", options: ["The same each month, like rent", "Random", "Optional"], answer: 0, why: "Know these first; flexible costs are where you save." },
  { q: "Comparing prices per gram or per ml helps…", options: ["Find the real cheaper option", "Waste time"], answer: 0, why: "Bigger packs aren't always cheaper per unit." },
  { q: "A missed streak day is…", options: ["The end", "A chance to restart, or use a freeze"], answer: 1, why: "Freezes cover a missed day. Just come back tomorrow." }
]

export const BADGES = [
  { id: "first_save", icon: "🌱", name: "First save", how: "Save into a goal for the first time" },
  { id: "streak_7", icon: "🔥", name: "Week streak", how: "Keep a 7-day streak" },
  { id: "streak_30", icon: "⚡", name: "Month streak", how: "Keep a 30-day streak" },
  { id: "streak_100", icon: "🏆", name: "100 days", how: "Keep a 100-day streak" },
  { id: "saved_100", icon: "🪙", name: "100 saved", how: "Save 100 in total" },
  { id: "saved_500", icon: "💰", name: "500 saved", how: "Save 500 in total" },
  { id: "saved_1000", icon: "🏦", name: "1,000 saved", how: "Save 1,000 in total" },
  { id: "challenges_4_month", icon: "🎯", name: "Challenger", how: "Finish 4 daily challenges in a month" },
  { id: "goal_reached", icon: "🎉", name: "Goal reached", how: "Fill up a savings goal" }
]

export const LEVELS = [
  { xp: 0, name: "Coin" },
  { xp: 100, name: "Piggy" },
  { xp: 300, name: "Saver" },
  { xp: 700, name: "Stacker" },
  { xp: 1500, name: "Vault" },
  { xp: 3000, name: "Legend" }
]

export function levelFor(xp) {
  let index = 0
  LEVELS.forEach((level, i) => {
    if (xp >= level.xp) {
      index = i
    }
  })
  const current = LEVELS[index]
  const next = LEVELS[index + 1] || null
  const ratio = next ? (xp - current.xp) / (next.xp - current.xp) : 1
  return { number: index + 1, name: current.name, next, ratio }
}

// Today's date (YYYY-MM-DD) in a given IANA time zone
export function todayIn(timeZone) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date())
  } catch {
    return new Intl.DateTimeFormat("en-CA").format(new Date())
  }
}

export function daysBetween(fromISO, toISO) {
  const from = Date.UTC(...fromISO.split("-").map((n, i) => Number(n) - (i === 1 ? 1 : 0)))
  const to = Date.UTC(...toISO.split("-").map((n, i) => Number(n) - (i === 1 ? 1 : 0)))
  return Math.round((to - from) / 86400000)
}

// Same pick for everyone on a given day, different the next day
function dayIndex(isoDate, length, salt) {
  let hash = salt
  for (const char of isoDate) {
    hash = (hash * 31 + char.charCodeAt(0)) % 100003
  }
  return hash % length
}

export function challengeFor(isoDate) {
  return CHALLENGES[dayIndex(isoDate, CHALLENGES.length, 7)]
}

export function tipFor(isoDate) {
  return TIPS[dayIndex(isoDate, TIPS.length, 13)]
}

// The streak as it stands today: still alive, kept by freezes, or broken
export function liveStreak(state, today) {
  if (!state || !state.last_active_date) {
    return { count: 0, doneToday: false, atRisk: false }
  }
  const gap = daysBetween(state.last_active_date, today)
  if (gap <= 0) {
    return { count: state.current_streak, doneToday: true, atRisk: false }
  }
  if (gap - 1 <= state.freezes) {
    return { count: state.current_streak, doneToday: false, atRisk: true, freezesNeeded: gap - 1 }
  }
  return { count: 0, doneToday: false, atRisk: false }
}
