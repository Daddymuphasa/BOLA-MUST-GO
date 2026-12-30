-- Postgres-only hardening for the private bola schema.
-- Apply as the database owner after schema.sql. Local SQLite ignores this file.
-- Set a password out of band: ALTER ROLE bola_app PASSWORD '...';

CREATE SCHEMA IF NOT EXISTS bola;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='bola_app') THEN
    CREATE ROLE bola_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  ELSE
    ALTER ROLE bola_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END $$;

ALTER TABLE IF EXISTS bola.runs ADD COLUMN IF NOT EXISTS flagged text;

ALTER TABLE bola.players ADD COLUMN IF NOT EXISTS username text;
CREATE UNIQUE INDEX IF NOT EXISTS players_username ON bola.players(lower(username));

REVOKE ALL ON SCHEMA bola FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA bola FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA bola FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA bola FROM PUBLIC;

DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA bola FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA bola FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA bola FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA bola FROM %I', r);
    END IF;
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA bola TO bola_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  bola.players, bola.sessions, bola.challenges, bola.runs,
  bola.limits, bola.reward_wallets, bola.team_entries
TO bola_app;
GRANT SELECT ON bola.player_summary TO bola_app;

ALTER TABLE bola.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE bola.players FORCE ROW LEVEL SECURITY;
ALTER TABLE bola.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bola.sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE bola.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE bola.challenges FORCE ROW LEVEL SECURITY;
ALTER TABLE bola.runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE bola.runs FORCE ROW LEVEL SECURITY;
ALTER TABLE bola.limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE bola.limits FORCE ROW LEVEL SECURITY;
ALTER TABLE bola.reward_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE bola.reward_wallets FORCE ROW LEVEL SECURITY;
ALTER TABLE bola.team_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE bola.team_entries FORCE ROW LEVEL SECURITY;

ALTER VIEW bola.player_summary SET (security_invoker = true);

DROP POLICY IF EXISTS bola_app_players ON bola.players;
DROP POLICY IF EXISTS bola_app_sessions ON bola.sessions;
DROP POLICY IF EXISTS bola_app_challenges ON bola.challenges;
DROP POLICY IF EXISTS bola_app_runs ON bola.runs;
DROP POLICY IF EXISTS bola_app_limits ON bola.limits;
DROP POLICY IF EXISTS bola_app_reward_wallets ON bola.reward_wallets;
DROP POLICY IF EXISTS bola_app_team_entries ON bola.team_entries;

CREATE POLICY bola_app_players ON bola.players FOR ALL TO bola_app USING (true) WITH CHECK (true);
CREATE POLICY bola_app_sessions ON bola.sessions FOR ALL TO bola_app USING (true) WITH CHECK (true);
CREATE POLICY bola_app_challenges ON bola.challenges FOR ALL TO bola_app USING (true) WITH CHECK (true);
CREATE POLICY bola_app_runs ON bola.runs FOR ALL TO bola_app USING (true) WITH CHECK (true);
CREATE POLICY bola_app_limits ON bola.limits FOR ALL TO bola_app USING (true) WITH CHECK (true);
CREATE POLICY bola_app_reward_wallets ON bola.reward_wallets FOR ALL TO bola_app USING (true) WITH CHECK (true);
CREATE POLICY bola_app_team_entries ON bola.team_entries FOR ALL TO bola_app USING (true) WITH CHECK (true);
