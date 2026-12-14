-- Give each transaction the date it happened, separate from when the row
-- was created. Existing rows default to today; the app sends the user's
-- local date on insert and edit.

alter table public.transactions
  add column if not exists transaction_date date not null default current_date;

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, transaction_date desc);
