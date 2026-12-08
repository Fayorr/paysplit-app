alter table public.salary_preferences
  alter column expected_payday drop not null,
  add column employer text check (char_length(btrim(employer)) between 1 and 160),
  add column monthly_salary_minor bigint check (monthly_salary_minor between 1 and 9007199254740991);
