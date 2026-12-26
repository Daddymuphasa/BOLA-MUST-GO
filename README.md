# Bola Must Go!

An endless, fictional Lagos arcade chase. Stay close for stronger hits and bigger payouts. After a trip or rice hit, press Jump when Recover appears to sprint back into range. Your second collision with a bus or fence ends your run. Rice does not count. Teammates continue until everyone has fallen or is at least 19 m behind. The two extra solo runners are visual crowd members.

The pace climbs from 11 m/s to 17.9 m/s after 30 seconds and 21.6 m/s after a minute, even with no earnings. Each ₦20,000 recovered adds more speed. Paired obstacles can appear after 95 metres. Rice throws start after 2.7 seconds and come more often as speed increases. Watch the landing ring and jump or change lanes.

Shared cash unlocks a keke at ₦20,000, a black SUV at ₦40,000 and one escort at ₦60,000. The convoy never exceeds two vehicles. Further milestones increase speed without adding cars. The SUV throws rice more frequently, and both SUVs alternate throws at a faster rate when the escort joins. Five landed hits across the team put him back on foot, including when he has an escort. Upgrades preserve hit progress. The ₦25,000 wreck bounty counts toward speed but cannot buy a replacement. New milestones after the wreck can upgrade him again after five seconds.

## Run

Use Node.js 22 or newer. Run `npm ci`, then `npm start` and open [localhost:4173](http://localhost:4173). Set the PORT environment variable to use a different port. Use a WebGL 2 browser. The cover, fonts and Three.js are served locally.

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

Choose Multiplayer and Create room. Give the five-digit code to up to three friends using the same server. They choose Multiplayer, enter the code and select Join room. Each guest selects Ready up. The host can start when all guests are ready. For testing on a second device, use the host's LAN address and port on a reachable private network. A localhost address only works on the host itself.

The Node server simulates at 60 ticks per second and sends room snapshots at 20 Hz. Rooms are transient and close when everyone leaves. Personal bests are per browser. Internet play needs a reachable Node server with WebSocket upgrades and HTTPS. Use a single instance for the in-memory rooms. This development build has no accounts, durable leaderboards, reconnects or public matchmaking.

## Verify

Run `npm test` for the simulation. With the server running, run `node verify-room.js` with the same PORT to exercise two real WebSocket clients.

## Rage bait

The first line starts 5–8 seconds into a run. Subsequent lines begin 17–26 seconds after the last line finishes. Everyone hears the same line in a room. Land two hits during speech, then swipe across the Talk Back prompt or press R within four seconds of the second hit. Each runner can earn ten seconds of double cash once per line. This stacks with proximity rewards and doubles wreck bounties. Damage stays unchanged.

Place MP3s beside server.js. Each entry in taunts.js uses the decoded duration in seconds and a list of caption pairs [start time, text]. To add a runner response, set replyFile and replySeconds on the matching entry and update reply with its transcript. The boost starts on the accepted input. The response plays after any remaining speech, or immediately if speech has ended. Restart the server and refresh the page after adding files.
