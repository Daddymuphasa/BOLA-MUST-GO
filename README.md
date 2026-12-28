# Bola Must Go!

An endless, fictional Lagos arcade chase. Stay close for stronger hits and bigger payouts. After a trip or rice hit, press Jump when Recover appears to sprint back into range. Your second collision with a bus or fence ends your run. Rice does not count. Teammates continue until everyone has fallen or is at least 19 m behind. The two extra solo runners are visual crowd members.

The pace climbs from 11 m/s to 17.9 m/s after 30 seconds and 21.6 m/s after a minute, even with no earnings. Each ₦20,000 recovered adds more speed. Paired obstacles can appear after 95 metres. Rice throws start after 2.7 seconds and come more often as speed increases. Watch the landing ring and jump or change lanes.

Shared cash unlocks a keke at ₦20,000, a black SUV at ₦40,000 and one escort at ₦60,000. The convoy never exceeds two vehicles. Further milestones increase speed without adding cars. The SUV throws rice more frequently, and both SUVs alternate throws at a faster rate when the escort joins. Five landed hits across the team put him back on foot, including when he has an escort. Upgrades preserve hit progress. The ₦25,000 wreck bounty counts toward speed but cannot buy a replacement. New milestones after the wreck can upgrade him again after five seconds.

## Run

Use Node.js 24. Run `npm ci`, then `npm start` and open [127.0.0.1:4173](http://127.0.0.1:4173). Use the exact origin configured for the server. Use a WebGL 2 browser. The cover, fonts and Three.js are served locally.

## Player accounts and admin

Open `/account.html` to sign in, see the last 25 verified scores, or sign out. Google, Ethereum and Solana identities have separate histories. The wallet flow needs an injected wallet provider and a message signature. It never requests a transfer. Guest bests stay in the browser. Solo verification replays inputs from a server-issued seed, with a 30-minute play limit, 18,000 inputs and a two-hour submission deadline. This rejects fabricated totals. Timing and score-rate outliers are stored on the run as `flagged` for admin review and are not auto-rejected. Starting a new solo run deletes that player's previous unfinished solo run. Multiplayer results come from the room simulation when a player falls or the chase ends. The server re-checks the session at save time and tells the client if the result could not be stored. Leaving early disconnects the runner.

The read-only `/admin.html` page lists players, recent runs and individual histories. The API checks the administrator's Google identity on every request. Set the following in a private local `.env.local` or the hosting environment. Restart or redeploy after changes.

| Variable | Purpose |
| --- | --- |
| APP_ORIGIN | Exact browser origin, without a trailing slash. Local default is http://127.0.0.1:4173. Set https://bola-must-go.vercel.app for production. |
| GOOGLE_CLIENT_ID | Public Web OAuth client ID with the app origin authorized in Google Auth Platform. No client secret is needed. |
| ADMIN_GOOGLE_SUB | Preferred admin pin: the immutable Google `sub` claim for the administrator. When set, email is ignored. |
| ADMIN_GOOGLE_EMAIL | Fallback single lowercase Gmail address for admin access when `ADMIN_GOOGLE_SUB` is unset. Leaving both unset disables admin access. |
| DATABASE_URL | Sensitive PostgreSQL connection string for the restricted bola_app login on the dedicated database. Use the transaction pooler on port 6543 with TLS certificate verification. Never use a database owner credential. |

Development falls back to local SQLite in `.bola.sqlite`. Production refuses that fallback. PostgreSQL uses a private `bola` schema: apply `schema.sql`, then `schema-postgres.sql`, as the owner. That second file enables and forces row-level security, creates the least-privilege `bola_app` role, grants only the needed table rights, and revokes `PUBLIC`, `anon` and `authenticated`. Keep that schema out of the public Data API. The server warns in development and refuses to start in production if Postgres is reached as a superuser, table owner, or a role other than `bola_app`. Running tests uses disposable in-memory data. Run `node --test`, `node build.js`, then `node verify-room.js` with the server running. The build copies only allowlisted client assets to `dist`.

## Rankings and airdrop records

The public leaderboard at `/ranks.html` refreshes every 15 seconds while visible. General ranks each signed-in runner's highest completed individual score across solo and multiplayer. Multiplayer shows the count of distinct accounts with a completed multiplayer run and ranks each team's best combined score from one chase. All 2–4 original members must finish on separate accounts for the team to rank. Equal cash shares a rank. Both boards have 50 entries per page and show your best position even on another page. Live room standings can include guests.

The results screen uses the existing 3D character and Lagos Rush soundtrack. The sound toggle also mutes the radio and game effects. Reduced motion displays a still pose. Multiplayer previews local movement and reconciles each acknowledged input with the host. Collision checks, scores and saved results remain on the host.

Register a wallet in My account using a separate message signature. One address per network per profile is allowed. A verified registration is for potential distributions only. It does not merge identities or grant account access. Removing a registration excludes it from later snapshots. It does not erase historical exports or wallet-based sign-in data.

The admin portal has a private JSON export capped at 10,000 addresses. The best individual scores for solo and multiplayer are in whole game naira. A missing score is null. A single player can have two rows. Flagged runs stay on the admin run list and in the export so they can be reviewed before any allocation. Verify registrations, deduplicate across networks, review suspicious play and agree on eligibility before allocating anything. Neither replay verification nor wallet ownership proves one unique human per player.

## Play

Open **Cast** to view the five animated characters. Drag across the street to orbit the model. The arrow buttons cycle through the cast. Select a runner to start a solo chase. The browser remembers that choice for Play Solo. Multiplayer assigns a different jersey to each room slot.

The story is fictional political satire. The character turnaround supplied for this project is served as a texture in the game. The Three.js models and joint animation live in `actors.js`. The camera, street, effects and quality settings live in `scene.js`.

### Hits and cash

In Cast, use **Test egg** on Chief Bola to preview the reaction. The button cycles through all six items. The cleaned voice is in `reaction.wav`. The game builds the impact sounds locally in `effects.js`. Simultaneous hits share one voice reaction.

| Item | Base damage | Sound |
|---|---:|---|
| Spit | 3 | PTUI! |
| Egg | 6 | SPLAT! |
| Stick | 8 | WHACK! |
| Stone | 10 | KONK! |
| Bottle | 12 | KRAASH! |
| Brick | 16 | KABOOM! |

Each damage point releases ₦1,000. Same-lane item hits add ₦3,000 and prevent the grab. Spit only works in the same lane and earns ₦3,000. For off-lane throws the meter credits the guaranteed share immediately. The chief reaches for a quarter of the drop, rounded to the nearest ₦1,000. Another successful hit within 0.76 seconds saves that share for the original thrower. The results show how much he took back.

Move with A/D or left/right. Jump with W or up. Tap Space to throw the held object, or spit when empty. Match the politician's lane for a bonus. Spit only scores in his lane. Jump striped barriers and steer around buses. A collision drops the held item and briefly blocks controls. Press P or Escape for the menu. On touchscreens swipe left or right to change lanes, up to jump or recover, and down to throw or spit. Swipe across the Talk Back prompt to reply.

## Multiplayer

Choose Multiplayer and Create room. Give the 10-character code to up to three friends using the same server. They choose Multiplayer, enter the code and select Join room. Failed joins are rate-limited per IP. Each guest selects Ready up. The host can start when all guests are ready. For testing on a second device, use the host's LAN address and port on a reachable private network. A localhost address only works on the host itself.

The Node server simulates at 60 ticks per second and sends room snapshots at 20 Hz. Rooms live in process memory and close when everyone leaves. Signed-in personal and team results are stored after the chase. There is no reconnect or public matchmaking. Internet play needs a reachable, long-running Node server with WebSocket upgrades and HTTPS. Use a single instance: rooms are not shared across processes. Vercel Functions, including the 300-second `maxDuration` on `api/ws.js`, cannot host these in-memory rooms for a full chase.

## Verify

Run `npm test` for the simulation. With the server running, run `node verify-room.js` with the same PORT to exercise two real WebSocket clients.

## Rage bait

The first line starts 5–8 seconds into a run. Subsequent lines begin 17–26 seconds after the last line finishes. Everyone hears the same line in a room. Land two hits during speech, then swipe across the Talk Back prompt or press R within four seconds of the second hit. Each runner can earn ten seconds of double cash once per line. This stacks with proximity rewards and doubles wreck bounties. Damage stays unchanged.

Place MP3s beside server.js. Each entry in taunts.js uses the decoded duration in seconds and a list of caption pairs [start time, text]. To add a runner response, set replyFile and replySeconds on the matching entry and update reply with its transcript. The boost starts on the accepted input. The response plays after any remaining speech, or immediately if speech has ended. Restart the server and refresh the page after adding files.
