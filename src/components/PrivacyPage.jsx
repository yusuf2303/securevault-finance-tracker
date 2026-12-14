import { onLinkClick } from "../lib/router"

// Plain-language summary of what SecureVault stores and where it goes.
// Keep this in sync with the database schema and Edge Functions.
export default function PrivacyPage() {
  return (
    <main className="dashboard legal">
      <a href="/" className="back-link" onClick={(event) => onLinkClick(event, "/")}>
        ← Back to SecureVault
      </a>
      <h1>Privacy</h1>
      <p className="lead">
        SecureVault is a budgeting app for students. Your financial data is yours: it's only used to
        show you your own numbers, it's never sold, and there are no ads.
      </p>

      <section>
        <h2>What we store</h2>
        <ul>
          <li>
            <strong>Your account:</strong> email address and a securely hashed password (handled by
            Supabase Auth). If you turn on 2FA, the authenticator secret is stored by Supabase Auth too.
          </li>
          <li>
            <strong>Transactions:</strong> name, amount, currency, category, date, and where it came from
            (typed, recurring, CSV import or receipt). Each one also stores the exchange rate used to
            convert it to your base currency.
          </li>
          <li>
            <strong>Recurring rules, budgets and savings goals</strong> that you create.
          </li>
          <li>
            <strong>Your profile:</strong> base and home currency, monthly income if you enter it, and
            reminder settings (frequency, hour and time zone).
          </li>
          <li>
            <strong>Receipt photos</strong> you scan, in a private storage folder only your account can open.
          </li>
          <li>
            <strong>Reminder devices:</strong> if you turn on reminders, a push address for each browser
            or phone, so notifications can reach it.
          </li>
          <li>
            <strong>AI usage counts:</strong> how many receipt scans and chat questions you used each day,
            to keep within the free limits. Not the questions themselves.
          </li>
        </ul>
        <p>
          Every table is protected by row-level security: the database only returns rows that belong to
          the signed-in account. The data is hosted by Supabase (Seoul region) and the app by Vercel.
        </p>
      </section>

      <section>
        <h2>What leaves SecureVault</h2>
        <ul>
          <li>
            <strong>Receipt scanning</strong> sends the photo to Google's Gemini API (free tier) to read
            the merchant, total and date. <strong>On the free tier, Google may use this content to improve
            its products.</strong> Don't scan anything you wouldn't want shared, and enter it by hand
            instead if you prefer.
          </li>
          <li>
            <strong>Ask about your money (AI chat)</strong> sends your question, your monthly totals by
            category and up to 300 recent transactions (name, category, date, amount) to the same Gemini
            free tier, under the same terms.
          </li>
          <li>
            <strong>Reminders</strong> go through your browser's push service (Google, Apple or Mozilla).
            The notification text is generic and contains no financial data.
          </li>
          <li>
            <strong>Exchange rates</strong> are downloaded from ExchangeRate-API. No personal data is sent.
          </li>
        </ul>
        <p>Nothing else is shared, and we don't use third-party trackers or advertising.</p>
      </section>

      <section>
        <h2>Offline</h2>
        <p>
          The installed app keeps a copy of your recent transactions and anything you add offline on your
          device until it syncs. Logging out clears that copy.
        </p>
      </section>

      <section>
        <h2>Your controls</h2>
        <ul>
          <li>
            <strong>Export:</strong> More → Privacy & security → download everything as JSON or CSV.
          </li>
          <li>
            <strong>Delete:</strong> More → Privacy & security → Delete account. This permanently removes
            your account, every transaction, rule, budget, goal, receipt photo and device. It can't be undone.
          </li>
          <li>
            <strong>2FA:</strong> add an authenticator app for a second sign-in step.
          </li>
          <li>
            <strong>Reminders</strong> are off unless you turn them on, and can be turned off any time.
          </li>
        </ul>
      </section>

      <p className="hint">Last updated 10 December 2026.</p>
    </main>
  )
}
