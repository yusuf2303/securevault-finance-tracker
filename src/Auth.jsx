import { useRef, useState } from "react"
import { supabase } from "./supabaseClient"
import { onLinkClick } from "./lib/router"
import BrandMark from "./components/BrandMark"

const FEATURES = [
  { icon: "🔥", title: "Savings streaks", text: "Tiny daily wins that add up" },
  { icon: "💱", title: "RM + home currency", text: "See both, no maths needed" },
  { icon: "📸", title: "Snap receipts", text: "Scan it, we fill it in" },
  { icon: "🔒", title: "Private by design", text: "Your data stays yours" }
]

function Auth() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isSignUp, setIsSignUp] = useState(false)
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setLoading(true)
    setMessage("")

    let response
if (isSignUp) {
 response = await supabase.auth.signUp({
  email,
  password,
  options: {
    emailRedirectTo: window.location.origin
  }
})
    } else {
      response = await supabase.auth.signInWithPassword({
        email,
        password
      })
    }

    const { data, error } = response

    if (error) {
      setMessage(error.message)
    } else if (isSignUp && !data.session) {
      setMessage("Check your email to confirm your account.")
    }

    setLoading(false)
  }

  function changeMode() {
    setIsSignUp(!isSignUp)
    setMessage("")
  }

  const emailRef = useRef(null)

  function startWith(signUp) {
    setIsSignUp(signUp)
    setMessage("")
    emailRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    emailRef.current?.focus({ preventScroll: true })
  }

  return (
    <main className="auth-page">
      <nav className="landing-nav">
        <span className="brand">
          <BrandMark />
          <strong>SecureVault</strong>
        </span>
        <button type="button" className="landing-nav-login" onClick={() => startWith(false)}>
          Log in
        </button>
      </nav>

      <div className="landing-grid">
        <section className="landing-hero">
          <span className="landing-pill">🎓 Made for students in Malaysia</span>
          <h1>
            Your money, sorted.
            <br />
            <span className="highlight">Your semester, stress-free.</span>
          </h1>
          <p className="landing-lead">
            Track your allowance, rent and makan in <strong>RM</strong>, set budgets that actually
            work, and build a <strong>savings streak</strong> you'll want to keep.
          </p>
          <div className="landing-actions">
            <button type="button" className="button-hero" onClick={() => startWith(true)}>
              Start free
            </button>
            <button type="button" className="button-hero-outline" onClick={() => startWith(false)}>
              I have an account
            </button>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="art-card art-balance">
              <span>This month</span>
              <strong>RM 938.40</strong>
              <em>left to spend</em>
            </div>
            <div className="art-card art-streak">
              <span className="art-flame">🔥</span>
              <div>
                <strong>6 days</strong>
                <span>saving streak</span>
              </div>
            </div>
            <div className="art-card art-goal">
              <span>✈️ Flight home</span>
              <div className="art-bar">
                <i />
              </div>
              <em>RM 620 / RM 1,800</em>
            </div>
          </div>
        </section>

        <section className="auth-card" id="get-started">
          <h2>{isSignUp ? "Create your account" : "Welcome back 👋"}</h2>
          <p className="auth-sub">
            {isSignUp ? "Free for students. Takes 30 seconds." : "Log in to see your money."}
          </p>

          <form onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Email</span>
              <input
                ref={emailRef}
                type="email"
                placeholder="you@student.edu.my"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </label>

            <label className="auth-field">
              <span>Password</span>
              <input
                type="password"
                placeholder="At least 6 characters"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={isSignUp ? "new-password" : "current-password"}
                minLength={6}
                required
              />
            </label>

            <button type="submit" className="button-hero auth-submit" disabled={loading}>
              {loading
                ? "Please wait..."
                : isSignUp
                  ? "Create account"
                  : "Log in"}
            </button>
          </form>

          <button type="button" className="auth-switch" onClick={changeMode}>
            {isSignUp
              ? "Already have an account? Log in"
              : "New here? Create an account"}
          </button>

          {message && (
            <p className="auth-message" role="status">
              {message}
            </p>
          )}
        </section>
      </div>

      <ul className="feature-grid">
        {FEATURES.map((feature) => (
          <li key={feature.title} className="feature-card">
            <span className="feature-icon" aria-hidden="true">
              {feature.icon}
            </span>
            <div>
              <strong>{feature.title}</strong>
              <span>{feature.text}</span>
            </div>
          </li>
        ))}
      </ul>

      <p className="auth-privacy">
        <a href="/privacy" onClick={(event) => onLinkClick(event, "/privacy")}>
          Privacy: what we store
        </a>
      </p>
    </main>
  )
}

export default Auth