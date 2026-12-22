-- =============================================================================
-- Migration 0005: Automated Periodic Report Generation via pg_cron
-- Schedules: daily, weekly, monthly, quarterly, annual (UTC -> Tashkent morning)
-- Requires pg_cron extension enabled in Supabase Dashboard -> Database -> Extensions.
-- =============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    -- Daily report at 01:00 UTC (06:00 Tashkent)
    PERFORM cron.schedule(
      'stti_daily_report',
      '0 1 * * *',
      $job$SELECT public.admin_generate_research_report('daily', now(), 'scheduled');$job$
    );

    -- Weekly report every Monday at 01:15 UTC
    PERFORM cron.schedule(
      'stti_weekly_report',
      '15 1 * * 1',
      $job$SELECT public.admin_generate_research_report('weekly', now(), 'scheduled');$job$
    );

    -- Monthly report on the 1st of every month at 01:30 UTC
    PERFORM cron.schedule(
      'stti_monthly_report',
      '30 1 1 * *',
      $job$SELECT public.admin_generate_research_report('monthly', now(), 'scheduled');$job$
    );

    -- Quarterly report on Jan 1, Apr 1, Jul 1, Oct 1 at 01:45 UTC
    PERFORM cron.schedule(
      'stti_quarterly_report',
      '45 1 1 1,4,7,10 *',
      $job$SELECT public.admin_generate_research_report('quarterly', now(), 'scheduled');$job$
    );

    -- Annual report on Jan 1 at 02:00 UTC
    PERFORM cron.schedule(
      'stti_annual_report',
      '0 2 1 1 *',
      $job$SELECT public.admin_generate_research_report('annual', now(), 'scheduled');$job$
    );
  ELSE
    RAISE NOTICE 'pg_cron extension is not yet enabled; enable it in Supabase Dashboard -> Extensions, then re-run migration 0005.';
  END IF;
END $$;
