# SecureVault

A responsive personal finance tracker built with React and Supabase. It allows users to sign up, record income and expenses, view their balance, and manage recent transactions securely.

# Features
User accounts with email authentication (Supabase Auth)

Add income and expense transactions

Automatically calculate income, expenses, and balance

Give each transaction a date (defaults to today)

Edit transactions to fix the type, category, name, amount or date

Delete transactions

Transactions stored securely in a Supabase (Postgres) database, scoped per user

Row Level Security (RLS) policies ensure users can only access their own data

Change input labels based on transaction type

Responsive design for desktop and smaller screens


# Technologies Used
- React
- JavaScript
- CSS
- Vite
- Supabase (Auth + Postgres database)
- Git and GitHub

## Run Locally

1. Clone the repository:

git clone https://github.com/yusuf2303/securevault-finance-tracker.git

2. Enter the project folder:

```bash
cd securevault-finance-tracker
```

3. Install the required packages:

```bash
npm install
```

4. Start the application:

```bash
npm run dev
```

## Database

The Supabase schema and RLS policies are in `supabase/migrations/`. Run them in order in the Supabase SQL editor (or with `supabase db push`) to recreate the database.

## AI features (free tier)

Receipt scanning runs in the `scan-receipt` Supabase Edge Function using the
Gemini API free tier, so the key never reaches the browser.

1. Create a free key at [Google AI Studio](https://aistudio.google.com) (Get API key).
2. In Supabase, open Edge Functions > Secrets and add `GEMINI_API_KEY`.
3. Optional secrets: `GEMINI_MODEL` (default `gemini-3.5-flash-lite`) and
   `RECEIPT_SCANS_PER_DAY` (default 5 per user).

The free quota is shared by every user of the Google project, so each user has a
daily cap tracked in the `ai_usage` table. When it runs out, the app opens the
quick-add form so the receipt can be entered by hand.

Deploy with `supabase functions deploy scan-receipt`.

## Future Improvements


Transaction categories
Monthly budgets
Charts and financial reports

## Live Demo

[Open SecureVault](https://securevault-finance-tracker.vercel.app/)

## Preview

![SecureVault finance tracker dashboard](./public/securevault-preview.png)
