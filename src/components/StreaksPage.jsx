import { useCallback, useEffect, useState } from "react"
import { supabase } from "../supabaseClient"
import { formatMoney } from "../lib/finance"
import { useProfile } from "../lib/profileContext"
import {
  BADGES,
  challengeFor,
  levelFor,
  liveStreak,
  tipFor,
  todayIn
} from "../lib/streaks"
import ProgressBar from "./ProgressBar"

const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kuala_Lumpur"

export default function StreaksPage({ onGoToGoals }) {
  const { profile } = useProfile()
  const base = profile.base_currency
  const [timeZone, setTimeZone] = useState(browserZone)
  const [state, setState] = useState(null)
  const [doneKinds, setDoneKinds] = useState([])
  const [badges, setBadges] = useState([])
  const [goals, setGoals] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [celebration, setCelebration] = useState(null)
  const [save, setSave] = useState({ amount: "", goalId: "" })
  const [picked, setPicked] = useState(null)

  const today = todayIn(timeZone)
  const challenge = challengeFor(today)
  const tip = tipFor(today)

  const load = useCallback(async () => {
    const { data: profileRow } = await supabase.from("profiles").select("timezone").maybeSingle()
    const zone = profileRow?.timezone || browserZone
    const day = todayIn(zone)
    const [streakResult, actionsResult, badgesResult, goalsResult] = await Promise.all([
      supabase.from("streak_state").select("*").maybeSingle(),
      supabase.from("daily_actions").select("kind").eq("action_date", day),
      supabase.from("user_badges").select("badge_id, earned_at"),
      supabase.from("savings_goals").select("id, name, target_amount, saved_amount").order("created_at")
    ])
    const failed = [streakResult, actionsResult, badgesResult, goalsResult].find((r) => r.error)
    if (failed) {
      setError(failed.error.message)
    } else {
      setError("")
    }
    setTimeZone(zone)
    setState(streakResult.data)
    setDoneKinds((actionsResult.data || []).map((row) => row.kind))
    setBadges((badgesResult.data || []).map((row) => row.badge_id))
    const goalRows = goalsResult.data || []
    setGoals(goalRows)
    setSave((current) => ({
      ...current,
      goalId: current.goalId || goalRows.find((g) => Number(g.saved_amount) < Number(g.target_amount))?.id || goalRows[0]?.id || ""
    }))
    setLoading(false)
  }, [])

  useEffect(() => {
    // Loading from Supabase is the external system this effect syncs with
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  async function complete(kind, extra = {}) {
    setBusy(true)
    setError("")
    const { data, error } = await supabase.rpc("complete_daily_action", { p_kind: kind, ...extra })
    setBusy(false)
    if (error) {
      setError(error.message)
      return false
    }
    const firstToday = !liveStreak(state, today).doneToday
    setCelebration({
      streak: data.current_streak,
      xp: data.xp_gained,
      firstToday,
      badges: (data.new_badges || []).map((id) => BADGES.find((b) => b.id === id)).filter(Boolean)
    })
    await load()
    return true
  }

  async function submitSave(event) {
    event.preventDefault()
    const amount = Number(save.amount)
    if (!(amount > 0)) {
      setError("Enter an amount above zero.")
      return
    }
    const ok = await complete("save", {
      p_amount: amount,
      p_goal_id: save.goalId || null,
      p_challenge_id: challenge.save ? challenge.id : null
    })
    if (ok) {
      setSave((current) => ({ ...current, amount: "" }))
    }
  }

  async function answerTip(index) {
    if (picked !== null) {
      return
    }
    setPicked(index)
    await complete("quiz")
  }

  if (loading) {
    return <p className="hint">Loading your streak…</p>
  }

  const streak = liveStreak(state, today)
  const xp = state?.xp || 0
  const level = levelFor(xp)
  const savedToday = doneKinds.includes("save")
  const challengeDone = doneKinds.includes("challenge")
  const quizDone = doneKinds.includes("quiz")

  return (
    <div className="streaks">
      {error && <p role="alert">{error}</p>}

      <section className={`streak-hero ${streak.doneToday ? "is-lit" : ""}`}>
        <div className="streak-flame" aria-hidden="true">
          {streak.doneToday ? "🔥" : "🕯️"}
        </div>
        <div>
          <p className="streak-count">
            {streak.count} day{streak.count === 1 ? "" : "s"}
          </p>
          <p className="streak-sub">
            {streak.doneToday
              ? "Streak kept for today. See you tomorrow!"
              : streak.atRisk && streak.freezesNeeded > 0
                ? `Do one thing today. ${streak.freezesNeeded} freeze${streak.freezesNeeded === 1 ? "" : "s"} will cover the missed day.`
                : streak.count > 0
                  ? "Do one thing today to keep your streak."
                  : "Do one thing today to start a streak."}
          </p>
        </div>
        <div className="streak-freezes" title="Streak freezes cover a missed day">
          🧊 {state?.freezes || 0}/2
        </div>
      </section>

      <section className="transactions-card streak-level">
        <div className="budget-row">
          <span className="transaction-name">
            Level {level.number} · {level.name}
          </span>
          <span className="budget-figure">{xp} XP</span>
        </div>
        <ProgressBar ratio={level.ratio} level="ok" label="Progress to next level" />
        <p className="transaction-meta goal-meta">
          {level.next ? `${level.next.xp - xp} XP to ${level.next.name}` : "Top level reached!"}
          {state?.longest_streak ? ` · Best streak ${state.longest_streak} days` : ""}
        </p>
      </section>

      <section className="transactions-card">
        <h2>Save today {savedToday && <span className="done-tick">✓ +10 XP</span>}</h2>
        {goals.length === 0 ? (
          <p className="hint">
            Create a savings goal first, then save into it here.{" "}
            <button type="button" className="link-button" onClick={onGoToGoals}>
              Add a goal
            </button>
          </p>
        ) : (
          <form className="stack-form" onSubmit={submitSave}>
            <div className="field-row">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                placeholder={`Amount (${base})`}
                aria-label="Amount saved"
                value={save.amount}
                onChange={(event) => setSave((current) => ({ ...current, amount: event.target.value }))}
              />
              <select
                aria-label="Goal"
                value={save.goalId}
                onChange={(event) => setSave((current) => ({ ...current, goalId: event.target.value }))}
              >
                {goals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="chips">
              {[1, 5, 10, 20].map((value) => (
                <button
                  key={value}
                  type="button"
                  className="chip"
                  onClick={() => setSave((current) => ({ ...current, amount: String(value) }))}
                >
                  {value}
                </button>
              ))}
            </div>
            <button type="submit" className="button-primary" disabled={busy}>
              I saved it
            </button>
          </form>
        )}
      </section>

      <section className="transactions-card">
        <h2>Today's challenge {challengeDone && <span className="done-tick">✓ +5 XP</span>}</h2>
        <p className="challenge-text">{challenge.text}</p>
        {challengeDone ? (
          <p className="hint">Done. Nice work!</p>
        ) : (
          <div className="challenge-actions">
            {challenge.save && goals.length > 0 && (
              <button
                type="button"
                className="button-secondary"
                onClick={() => setSave((current) => ({ ...current, amount: String(challenge.save) }))}
              >
                Fill in {formatMoney(challenge.save, base)} above
              </button>
            )}
            <button
              type="button"
              className="button-primary"
              disabled={busy}
              onClick={() => complete("challenge", { p_challenge_id: challenge.id })}
            >
              I did it
            </button>
          </div>
        )}
      </section>

      <section className="transactions-card">
        <h2>Money tip {quizDone && <span className="done-tick">✓ +5 XP</span>}</h2>
        <p className="challenge-text">{tip.q}</p>
        <div className="quiz-options">
          {tip.options.map((option, index) => {
            const revealed = picked !== null || quizDone
            const className = revealed
              ? index === tip.answer
                ? "quiz-option is-right"
                : index === picked
                  ? "quiz-option is-wrong"
                  : "quiz-option"
              : "quiz-option"
            return (
              <button
                key={option}
                type="button"
                className={className}
                disabled={revealed || busy}
                onClick={() => answerTip(index)}
              >
                {option}
              </button>
            )
          })}
        </div>
        {(picked !== null || quizDone) && <p className="hint">{tip.why}</p>}
      </section>

      <section className="transactions-card">
        <h2>Badges</h2>
        <ul className="badge-shelf">
          {BADGES.map((badge) => {
            const earned = badges.includes(badge.id)
            return (
              <li key={badge.id} className={earned ? "is-earned" : ""} title={badge.how}>
                <span className="badge-icon" aria-hidden="true">
                  {earned ? badge.icon : "🔒"}
                </span>
                <span className="badge-name">{badge.name}</span>
                {!earned && <span className="badge-how">{badge.how}</span>}
              </li>
            )
          })}
        </ul>
      </section>

      {celebration && (
        <div className="celebration" role="status" onClick={() => setCelebration(null)}>
          <div className="celebration-card">
            <div className="celebration-flame" aria-hidden="true">
              🔥
            </div>
            <p className="streak-count">
              {celebration.firstToday ? `${celebration.streak}-day streak!` : "Nice!"}
            </p>
            {celebration.xp > 0 && <p>+{celebration.xp} XP</p>}
            {celebration.badges.map((badge) => (
              <p key={badge.id}>
                {badge.icon} New badge: {badge.name}
              </p>
            ))}
            <button type="button" className="button-primary" onClick={() => setCelebration(null)}>
              Keep going
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
