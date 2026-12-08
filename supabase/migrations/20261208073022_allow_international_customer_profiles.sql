alter table public.customer_profiles
  drop constraint customer_profiles_country_check,
  drop constraint customer_profiles_phone_number_check,
  add constraint customer_profiles_country_check check (country ~ '^[A-Z]{2}$'),
  add constraint customer_profiles_phone_number_check check (
    phone_number ~ '^[+][1-9][0-9]{1,14}$'
    and (country <> 'NG' or phone_number ~ '^[+]234[789][0-9]{9}$')
  );
