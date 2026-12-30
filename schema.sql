CREATE TABLE IF NOT EXISTS players (
  id text PRIMARY KEY, provider text NOT NULL, subject text NOT NULL,
  username text, label text NOT NULL, joined bigint NOT NULL, last_login bigint NOT NULL,
  UNIQUE(provider,subject),
  CHECK(provider IN ('google','ethereum','solana'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token text PRIMARY KEY, player text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  expires bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS challenges (
  token text PRIMARY KEY, provider text NOT NULL, subject text NOT NULL,
  payload text NOT NULL, expires bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS runs (
  id text PRIMARY KEY, player text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  mode text NOT NULL, seed integer NOT NULL, started bigint NOT NULL, finished bigint,
  cash bigint, distance integer, hits integer, bumps integer, seconds integer,
  flagged text,
  CHECK(mode IN ('solo','team')),
  CHECK((finished IS NULL AND cash IS NULL AND distance IS NULL AND hits IS NULL AND bumps IS NULL AND seconds IS NULL)
     OR (finished IS NOT NULL AND finished>=started AND coalesce(cash,-1)>=0 AND coalesce(distance,-1)>=0
         AND coalesce(hits,-1)>=0 AND coalesce(bumps,-1)>=0 AND coalesce(seconds,-1)>=0))
);
CREATE INDEX IF NOT EXISTS runs_history ON runs(player,finished DESC);
CREATE INDEX IF NOT EXISTS runs_recent ON runs(finished DESC);
CREATE TABLE IF NOT EXISTS limits (bucket text PRIMARY KEY, uses integer NOT NULL, expires bigint NOT NULL);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS sessions_player ON sessions(player);
CREATE INDEX IF NOT EXISTS challenge_expiry ON challenges(expires);
CREATE INDEX IF NOT EXISTS pending_expiry ON runs(started) WHERE finished IS NULL;
CREATE INDEX IF NOT EXISTS limit_expiry ON limits(expires);
CREATE TABLE IF NOT EXISTS reward_wallets (
  player text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  network text NOT NULL CHECK(network IN ('solana','bsc')),
  address text NOT NULL, verified bigint NOT NULL,
  PRIMARY KEY(player,network), UNIQUE(network,address)
);
CREATE INDEX IF NOT EXISTS ranked_runs ON runs(mode,player,cash DESC,finished) WHERE finished IS NOT NULL;
CREATE TABLE IF NOT EXISTS team_entries (
  run_id text PRIMARY KEY REFERENCES runs(id) ON DELETE CASCADE,
  match_id text NOT NULL,
  expected integer NOT NULL CHECK(expected BETWEEN 2 AND 4)
);
CREATE INDEX IF NOT EXISTS entries_match ON team_entries(match_id);
CREATE VIEW IF NOT EXISTS player_summary AS
  SELECT p.id,p.label,p.provider,p.joined,p.last_login,
         count(r.id) AS games,coalesce(max(r.cash),0) AS best,
         coalesce(sum(r.cash),0) AS total_cash,coalesce(sum(r.hits),0) AS total_hits,
         coalesce(sum(r.distance),0) AS total_metres,max(r.finished) AS last_run
  FROM players p LEFT JOIN runs r ON r.player=p.id AND r.finished IS NOT NULL
  GROUP BY p.id,p.label,p.provider,p.joined,p.last_login;
