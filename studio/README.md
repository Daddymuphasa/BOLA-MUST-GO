# ANGRY YOUTHS ng

The first nine entries in `edits.json` are full-length posts in release order. The roundup plays 08, 09 and 06 in full. Keep this order because the dialogue masks and credits refer to these positions.

## Rebuild the edition

Run these commands from the project root. Source recordings, fonts, audio models and finished videos stay in the local, ignored `.studio` folder. The game serves only the compressed audio and metadata under `broadcast`.

1. Place each source in `.studio/sources/<post-id>.mp4`. Keep the original timing. The speech masks apply only to the reviewed copies.
2. Use `.studio/game.mp4` or run `node studio/record.mjs` and start the capture at `http://127.0.0.1:4198`. After the 2,400 frames finish, encode them with `ffmpeg -framerate 20 -i .studio/frames/%d.jpg -c:v libx264 -crf 17 -pix_fmt yuv420p .studio/game.mp4`. This run uses the local game simulation and never submits scores.
3. For posts 01, 03 and 04, use the reviewed dialogue stems in `.studio/voice-0.wav`, `.studio/voice-2.wav` and `.studio/voice-3.wav`. To regenerate them, run `python studio/dialogue.py` with NumPy, ONNX Runtime, FFmpeg and a local `.studio/Kim_Vocal_2.onnx` model. Listen for any remaining music or missing dialogue before export.
4. Put the licensed fonts `impact.ttf`, `arialbd.ttf` and `georgiaz.ttf` in `.studio`. Run `node studio/render.mjs` with FFmpeg and FFprobe on PATH. Use `--cpu` if NVENC is unavailable or `--audio-only` for just the MP3s. The broadcast EQ and compression affect the radio recordings only.
5. Run `python studio/package.py` after rendering. It checks durations, writes the ZIP and checks all entries. Run `node --test` and `node build.js` to verify the game.

## Future stories

Add reviewed, full spoken recordings to `broadcast` and publish the updated playlist after the MP3s are available. Keep the post date, category, source URL and creator credit with each recording. Use the radio processing in `prepare` once per source. Avoid synthetic voiceovers and music-only breaks. The player refreshes the playlist without interrupting a story in progress.
