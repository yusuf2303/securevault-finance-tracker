import { useMemo, useState } from "react"
import Papa from "papaparse"
import { supabase } from "../supabaseClient"
import { categories, formatDate, formatMoney, guessCategory } from "../lib/finance"
import { guessMapping, normaliseText, parseAmount, parseDate, sha256 } from "../lib/csv"
import { useProfile } from "../lib/profileContext"
import CurrencySelect from "./CurrencySelect"

const BATCH_SIZE = 500

// Upload a bank CSV, map its columns, review, then import without duplicates.
export default function ImportPage({ transactions, onImported }) {
  const { profile } = useProfile()
  const [currency, setCurrency] = useState(profile.base_currency)
  const [fileName, setFileName] = useState("")
  const [headers, setHeaders] = useState([])
  const [rows, setRows] = useState([])
  const [mapping, setMapping] = useState(null)
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState("")

  function reset() {
    setFileName("")
    setHeaders([])
    setRows([])
    setMapping(null)
    setPreview(null)
    setError("")
  }

  function onFile(event) {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }
    reset()
    setResult("")
    setFileName(file.name)

    Papa.parse(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (header) => header.trim(),
      complete: ({ data, meta }) => {
        const fields = (meta.fields || []).filter(Boolean)
        if (fields.length < 2 || data.length === 0) {
          setError("That file doesn't look like a CSV with a header row.")
          return
        }
        setHeaders(fields)
        setRows(data)
        setMapping(guessMapping(fields))
      },
      error: (parseError) => setError(parseError.message)
    })
  }

  function updateMapping(field, value) {
    setMapping((current) => ({ ...current, [field]: value }))
    setPreview(null)
  }

  const mappingReady =
    mapping &&
    mapping.date &&
    mapping.description &&
    (mapping.amountMode === "single" ? mapping.amount : mapping.debit || mapping.credit)

  async function buildPreview() {
    setBusy(true)
    setError("")

    // Hashes already in the database, so re-importing the same file is a no-op
    const { data: existingHashes, error: hashError } = await supabase
      .from("transactions")
      .select("import_hash")
      .not("import_hash", "is", null)

    if (hashError) {
      setError(hashError.message)
      setBusy(false)
      return
    }

    const known = new Set(existingHashes.map((row) => row.import_hash))
    const existingKeys = new Set(
      transactions.map(
        (transaction) =>
          `${transaction.transaction_date}|${Math.abs(transaction.amount).toFixed(2)}|${transaction.currency}|${transaction.type}`
      )
    )
    const seenInFile = new Map()
    const items = []

    for (const [index, row] of rows.entries()) {
      const date = parseDate(row[mapping.date], mapping.dateFormat)
      const description = String(row[mapping.description] || "").trim()

      let signed
      if (mapping.amountMode === "single") {
        signed = parseAmount(row[mapping.amount])
      } else {
        const debit = parseAmount(row[mapping.debit])
        const credit = parseAmount(row[mapping.credit])
        signed = debit ? -Math.abs(debit) : credit ? Math.abs(credit) : null
      }

      if (!date || signed === null || signed === 0) {
        items.push({ index, raw: row, problem: "Couldn't read the date or amount", include: false })
        continue
      }

      const type = signed < 0 ? "expense" : "income"
      const amount = Math.round(Math.abs(signed) * 100) / 100
      const name = (description || "Imported transaction").slice(0, 80)
      const mappedCategory = mapping.category ? String(row[mapping.category] || "").trim() : ""
      const category = categories.find(
        (cat) => cat.toLowerCase() === mappedCategory.toLowerCase()
      ) || guessCategory(description)

      // Identical rows in one file (two RM5 coffees the same day) stay distinct
      const key = `${date}|${amount.toFixed(2)}|${type}|${normaliseText(description)}`
      const occurrence = (seenInFile.get(key) || 0) + 1
      seenInFile.set(key, occurrence)
      const hash = await sha256(`${key}|${occurrence}`)

      let status = "new"
      if (known.has(hash)) {
        status = "imported"
      } else if (existingKeys.has(`${date}|${amount.toFixed(2)}|${currency}|${type}`)) {
        status = "possible"
      }

      items.push({
        index,
        date,
        name,
        amount,
        type,
        category,
        hash,
        status,
        include: status === "new"
      })
    }

    setPreview(items)
    setBusy(false)
  }

  function toggle(index) {
    setPreview((current) =>
      current.map((item) =>
        item.index === index && !item.problem && item.status !== "imported"
          ? { ...item, include: !item.include }
          : item
      )
    )
  }

  function setCategory(index, category) {
    setPreview((current) =>
      current.map((item) => (item.index === index ? { ...item, category } : item))
    )
  }

  const counts = useMemo(() => {
    const list = preview || []
    return {
      selected: list.filter((item) => item.include).length,
      imported: list.filter((item) => item.status === "imported").length,
      possible: list.filter((item) => item.status === "possible").length,
      problems: list.filter((item) => item.problem).length
    }
  }, [preview])

  async function runImport() {
    const selected = preview.filter((item) => item.include)
    if (selected.length === 0) {
      return
    }
    setBusy(true)
    setError("")

    let added = 0
    for (let start = 0; start < selected.length; start += BATCH_SIZE) {
      const batch = selected.slice(start, start + BATCH_SIZE).map((item) => ({
        name: item.name,
        amount: item.amount,
        currency,
        type: item.type,
        category: item.category,
        transaction_date: item.date,
        source: "import",
        import_hash: item.hash
      }))

      const { data, error } = await supabase
        .from("transactions")
        .upsert(batch, { onConflict: "user_id,import_hash", ignoreDuplicates: true })
        .select("id")

      if (error) {
        setError(`Stopped after ${added} rows: ${error.message}`)
        setBusy(false)
        onImported()
        return
      }
      added += data.length
    }

    setBusy(false)
    setResult(`Imported ${added} transaction${added === 1 ? "" : "s"} from ${fileName}.`)
    reset()
    onImported()
  }

  const columnSelect = (field, label, optional = false) => (
    <label className="labelled-input">
      <span>{label}</span>
      <select value={mapping[field]} onChange={(event) => updateMapping(field, event.target.value)}>
        <option value="">{optional ? "None" : "Choose a column"}</option>
        {headers.map((header) => (
          <option key={header} value={header}>
            {header}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <>
      <section className="form-card">
        <h2>Import from CSV</h2>
        <p className="hint">
          Download a statement as CSV from your bank or e-wallet, then choose it here. Rows you've
          already imported are skipped.
        </p>

        {result && <p className="success">{result}</p>}

        <label className="file-picker">
          <input type="file" accept=".csv,text/csv" onChange={onFile} />
          <span>{fileName || "Choose CSV file"}</span>
        </label>

        {error && <p role="alert">{error}</p>}

        {mapping && (
          <div className="stack-form mapping">
            <p className="hint">
              {rows.length} rows found. Check which column is which:
            </p>
            <div className="field-row">
              {columnSelect("date", "Date")}
              <label className="labelled-input">
                <span>Date format</span>
                <select
                  value={mapping.dateFormat}
                  onChange={(event) => updateMapping("dateFormat", event.target.value)}
                >
                  <option value="DMY">Day/Month/Year</option>
                  <option value="MDY">Month/Day/Year</option>
                  <option value="YMD">Year-Month-Day</option>
                </select>
              </label>
            </div>
            {columnSelect("description", "Description")}

            <div className="segmented">
              <button
                type="button"
                className={mapping.amountMode === "single" ? "is-active" : ""}
                onClick={() => updateMapping("amountMode", "single")}
              >
                One amount column
              </button>
              <button
                type="button"
                className={mapping.amountMode === "split" ? "is-active" : ""}
                onClick={() => updateMapping("amountMode", "split")}
              >
                Debit and credit
              </button>
            </div>

            {mapping.amountMode === "single" ? (
              <>
                {columnSelect("amount", "Amount")}
                <p className="hint">Negative amounts become expenses, positive ones income.</p>
              </>
            ) : (
              <div className="field-row">
                {columnSelect("debit", "Debit (money out)", true)}
                {columnSelect("credit", "Credit (money in)", true)}
              </div>
            )}

            {columnSelect("category", "Category", true)}

            <label className="labelled-input">
              <span>Currency of this statement</span>
              <CurrencySelect
                value={currency}
                onChange={(value) => {
                  setCurrency(value)
                  setPreview(null)
                }}
              />
            </label>

            <button
              type="button"
              className="button-primary"
              disabled={!mappingReady || busy}
              onClick={buildPreview}
            >
              {busy && !preview ? "Checking..." : "Preview"}
            </button>
          </div>
        )}
      </section>

      {preview && (
        <section className="transactions-card">
          <h2>Review</h2>
          <p className="hint">
            {counts.selected} to import
            {counts.imported > 0 && ` · ${counts.imported} already imported`}
            {counts.possible > 0 && ` · ${counts.possible} may already be in SecureVault (unticked)`}
            {counts.problems > 0 && ` · ${counts.problems} couldn't be read`}
          </p>

          <ul className="import-list">
            {preview.map((item) =>
              item.problem ? (
                <li key={item.index} className="is-problem">
                  <div className="transaction-info">
                    <span className="transaction-name">Row {item.index + 2}</span>
                    <span className="transaction-meta">{item.problem}</span>
                  </div>
                </li>
              ) : (
                <li key={item.index} className={item.include ? undefined : "is-paused"}>
                  <input
                    type="checkbox"
                    aria-label={`Import ${item.name}`}
                    checked={item.include}
                    disabled={item.status === "imported"}
                    onChange={() => toggle(item.index)}
                  />
                  <div className="transaction-info">
                    <span className="transaction-name">{item.name}</span>
                    <span className="transaction-meta">
                      {formatDate(item.date)}
                      {item.status === "imported" && (
                        <span className="source-badge">Already imported</span>
                      )}
                      {item.status === "possible" && (
                        <span className="source-badge warn">Possible duplicate</span>
                      )}
                    </span>
                  </div>
                  <select
                    aria-label="Category"
                    value={item.category}
                    onChange={(event) => setCategory(item.index, event.target.value)}
                  >
                    {categories.map((cat) => (
                      <option key={cat}>{cat}</option>
                    ))}
                  </select>
                  <span className={item.type === "expense" ? "amount-negative" : "amount-positive"}>
                    {formatMoney(item.type === "expense" ? -item.amount : item.amount, currency)}
                  </span>
                </li>
              )
            )}
          </ul>

          <div className="form-actions">
            <button
              type="button"
              className="button-primary"
              disabled={busy || counts.selected === 0}
              onClick={runImport}
            >
              {busy ? "Importing..." : `Import ${counts.selected}`}
            </button>
            <button type="button" className="button-secondary" onClick={reset}>
              Cancel
            </button>
          </div>
        </section>
      )}
    </>
  )
}
