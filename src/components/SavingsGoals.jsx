import { useCallback, useEffect, useState } from "react"
import { supabase } from "../supabaseClient"
import { formatDate, formatMoney, todayISO } from "../lib/finance"
import { useProfile } from "../lib/profileContext"
import ProgressBar from "./ProgressBar"

const GOAL_COLUMNS = "id, name, target_amount, saved_amount, target_date"

function monthsUntil(isoDate) {
  const [y1, m1] = todayISO().split("-").map(Number)
  const [y2, m2] = isoDate.split("-").map(Number)
  return (y2 - y1) * 12 + (m2 - m1)
}

export default function SavingsGoals() {
  const { profile } = useProfile()
  const base = profile.base_currency
  const [goals, setGoals] = useState([])
  const [form, setForm] = useState({ name: "", target: "", date: "" })
  const [adding, setAdding] = useState({})
  const [error, setError] = useState("")

  const loadGoals = useCallback(async () => {
    const { data, error } = await supabase.from("savings_goals").select(GOAL_COLUMNS).order("created_at")
    if (error) {
      setError(error.message)
    } else {
      setGoals(data)
    }
  }, [])

  useEffect(() => {
    // Loading from Supabase is the external system this effect syncs with
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadGoals()
  }, [loadGoals])

  async function addGoal(event) {
    event.preventDefault()
    const target = Number(form.target)
    if (!form.name.trim() || !(target > 0)) {
      setError("Give the goal a name and a target above zero.")
      return
    }
    setError("")
    const { error } = await supabase.from("savings_goals").insert({
      name: form.name.trim(),
      target_amount: target,
      target_date: form.date || null
    })
    if (error) {
      setError(error.message)
      return
    }
    setForm({ name: "", target: "", date: "" })
    loadGoals()
  }

  async function addToGoal(goal, sign) {
    const value = Number(adding[goal.id])
    if (!(value > 0)) {
      return
    }
    // Adding goes through the streak function, so it counts as today's save.
    // Taking money out is a plain update and doesn't touch the streak.
    const { error } =
      sign > 0
        ? await supabase.rpc("complete_daily_action", {
            p_kind: "save",
            p_amount: value,
            p_goal_id: goal.id
          })
        : await supabase
            .from("savings_goals")
            .update({ saved_amount: Math.max(0, Number(goal.saved_amount) - value) })
            .eq("id", goal.id)
    if (error) {
      setError(error.message)
      return
    }
    setAdding((current) => ({ ...current, [goal.id]: "" }))
    loadGoals()
  }

  async function deleteGoal(goal) {
    if (!window.confirm(`Delete the goal "${goal.name}"?`)) {
      return
    }
    const { error } = await supabase.from("savings_goals").delete().eq("id", goal.id)
    if (error) {
      setError(error.message)
      return
    }
    loadGoals()
  }

  return (
    <section className="transactions-card">
      <h2>Savings goals</h2>
      {error && <p role="alert">{error}</p>}

      <ul className="budget-list">
        {goals.map((goal) => {
          const target = Number(goal.target_amount)
          const saved = Number(goal.saved_amount)
          const remaining = Math.max(0, target - saved)
          const months = goal.target_date ? monthsUntil(goal.target_date) : null
          return (
            <li key={goal.id}>
              <div className="budget-row">
                <span className="transaction-name">{goal.name}</span>
                <span className="budget-figure">
                  {formatMoney(saved, base)} / {formatMoney(target, base)}
                </span>
              </div>
              <ProgressBar
                ratio={saved / target}
                level={saved >= target ? "done" : "ok"}
                label={`${goal.name} progress`}
              />
              <p className="transaction-meta goal-meta">
                {saved >= target
                  ? "Goal reached!"
                  : months && months > 0
                    ? `Save ${formatMoney(remaining / months, base)} a month to reach it by ${formatDate(goal.target_date)}`
                    : goal.target_date
                      ? `${formatMoney(remaining, base)} to go, due ${formatDate(goal.target_date)}`
                      : `${formatMoney(remaining, base)} to go`}
              </p>
              <div className="goal-actions">
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  placeholder="Amount"
                  aria-label={`Amount for ${goal.name}`}
                  value={adding[goal.id] || ""}
                  onChange={(event) =>
                    setAdding((current) => ({ ...current, [goal.id]: event.target.value }))
                  }
                />
                <button type="button" className="button-primary" onClick={() => addToGoal(goal, 1)}>
                  Add
                </button>
                <button type="button" className="button-secondary" onClick={() => addToGoal(goal, -1)}>
                  Take out
                </button>
                <button type="button" className="link-button" onClick={() => deleteGoal(goal)}>
                  Delete
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      <form className="stack-form" onSubmit={addGoal}>
        <input
          type="text"
          maxLength={60}
          placeholder="New goal, e.g. Flight home"
          aria-label="Goal name"
          value={form.name}
          onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
        />
        <div className="field-row">
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            placeholder={`Target (${base})`}
            aria-label="Target amount"
            value={form.target}
            onChange={(event) => setForm((current) => ({ ...current, target: event.target.value }))}
          />
          <label className="labelled-input">
            <span>By (optional)</span>
            <input
              type="date"
              value={form.date}
              onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}
            />
          </label>
        </div>
        <button type="submit" className="button-secondary">
          Add goal
        </button>
      </form>
    </section>
  )
}
