-- Schedule the on-this-day Edge Function daily at 9:00 AM UTC.
-- Requires pg_cron and pg_net extensions enabled in Supabase dashboard.
--
-- Before running this migration, store your service role key in Vault:
--   SELECT vault.create_secret('YOUR_SERVICE_ROLE_KEY', 'service_role_key');
-- Run that line once in the SQL editor (Settings → API → service_role key).

SELECT cron.schedule(
  'on-this-day-daily',
  '0 9 * * *',
  $$
  SELECT net.http_post(
    url     := 'https://wfudefmrsfkjwxtdqklv.supabase.co/functions/v1/on-this-day',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer ' || (
        SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key'
      )
    ),
    body    := '{}'::jsonb
  )
  $$
);
