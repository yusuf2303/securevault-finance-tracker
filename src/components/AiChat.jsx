import { useRef, useState } from "react"
import { supabase } from "../supabaseClient"

const EXAMPLES = [
  "How much did I spend on food last month?",
  "What's my biggest expense this month?",
  "How much rent have I paid this year?"
]

async function errorText(error) {
  try {
    const body = await error.context.json()
    if (body?.error) {
      return body.error
    }
  } catch {
    // fall through
  }
  return "Couldn't answer that right now. Please try again later."
}

// Questions are answered from the user's own transactions by the `ask`
// Edge Function (Gemini free tier, daily limit per user).
export default function AiChat() {
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState("")
  const [busy, setBusy] = useState(false)
  const [left, setLeft] = useState(null)
  const listRef = useRef(null)

  async function ask(text) {
    const trimmed = text.trim()
    if (!trimmed || busy) {
      return
    }
    setQuestion("")
    setBusy(true)
    setMessages((current) => [...current, { role: "user", text: trimmed }])

    const { data, error } = await supabase.functions.invoke("ask", { body: { question: trimmed } })
    const reply = error ? await errorText(error) : data.answer
    if (!error && typeof data.questions_left === "number") {
      setLeft(data.questions_left)
    }

    setMessages((current) => [...current, { role: "assistant", text: reply, error: Boolean(error) }])
    setBusy(false)
    requestAnimationFrame(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight }))
  }

  return (
    <section className="transactions-card chat-card">
      <h2>Ask about your money</h2>

      {messages.length === 0 ? (
        <div className="chips">
          {EXAMPLES.map((example) => (
            <button key={example} type="button" className="chip" onClick={() => ask(example)}>
              {example}
            </button>
          ))}
        </div>
      ) : (
        <div className="chat-log" ref={listRef} aria-live="polite">
          {messages.map((message, index) => (
            <p key={index} className={`chat-bubble chat-${message.role}${message.error ? " chat-error" : ""}`}>
              {message.text}
            </p>
          ))}
          {busy && <p className="chat-bubble chat-assistant chat-typing">Thinking...</p>}
        </div>
      )}

      <form
        className="chat-form"
        onSubmit={(event) => {
          event.preventDefault()
          ask(question)
        }}
      >
        <input
          type="text"
          maxLength={300}
          placeholder="e.g. How much did I spend on food in November?"
          aria-label="Question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <button type="submit" className="button-primary" disabled={busy || !question.trim()}>
          Ask
        </button>
      </form>
      <p className="hint chat-note">
        Answers use only your own transactions and can be wrong, so double-check important numbers.
        {left !== null && ` ${left} question${left === 1 ? "" : "s"} left today.`}
      </p>
    </section>
  )
}
