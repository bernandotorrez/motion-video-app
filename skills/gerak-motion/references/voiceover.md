# Voiceover Guide — Built-in Free Neural TTS, Gemini AI Studio & ElevenLabs

`scripts/voice.mjs` supports **three voiceover engines automatically** (plus pure visual no-TTS mode):

## 1. FREE Built-in Neural TTS (Default — Zero API Key Needed!)
Works immediately out of the box with zero account, zero API key, and real `WordBoundary` timestamps for 2-tone active-word captions:
- `id-ID-ArdiNeural` — Pria Indonesia (berwibawa, cocok dokumenter & explainer sains)
- `id-ID-GadisNeural` — Wanita Indonesia (ramah, hangat, cocok edukasi & storytelling)
- `en-US-AndrewMultilingualNeural` — Warm English/Multilingual male narrator
- `en-US-AvaMultilingualNeural` — Expressive English/Multilingual female narrator
- `en-US-BrianMultilingualNeural` — Deep documentary English male narrator

## 2. Google Gemini TTS (Free Daily Tier via Google AI Studio)
Uses `gemini-2.5-flash-preview-tts` with expressive voices (`Orus`, `Kore`, `Puck`, `Aoede`, `Charon`, `Fenrir`):
```bash
node <SKILL_DIR>/scripts/setup-elevenlabs.mjs --gemini-key "AIza..." --voice "Orus"
```

## 3. ElevenLabs (Premium Voices + Exact Word Alignment)
All commands print JSON; the key is only ever shown masked. Config: `~/.gerak-motion/config.json` (mode `0600`).

| Goal | Command |
|---|---|
| Connected? Voice, model, credits left | `node <SKILL_DIR>/scripts/setup-elevenlabs.mjs --status` |
| Connect (key is validated before saving) | `… --key "sk_..."` |
| Find voices in the account | `… --list-voices --language id --gender male [--age old] [--accent ...] [--search "storyteller"] [--limit 12]` |
| Remember a voice | `… --set-voice VOICE_ID` |
| Model | `… --model kualitas` (Multilingual v2) or `… --model hemat` (Flash v2.5, ~50% credits) |
| Indonesian sample (~80 credits) | `… --preview VOICE_ID --out ./contoh.mp3 [--text "..."]` |
| Disconnect | `… --clear` (ElevenLabs only) / `… --clear-all` |

- `--list-voices` returns `id, name, gender, age, accent, useCase, description, languages, previewUrl` and `verifiedForLanguage` (voices verified for the requested language are listed first). `previewUrl` is a free sample, usually English.
- The account only lists premade voices plus voices the user saved. Native Indonesian voices are in **elevenlabs.io → Voices → Library**; the user clicks **Add to My Voices**, then they show up in `--list-voices`.
- `voice.mjs` with `"provider": "elevenlabs"`:
  - uses the saved voice (or `--voice` / script `"voice"`, when it is an ElevenLabs id) and model (`"model"` in script.json or `--model`);
  - checks remaining credits first and exits with code `2` + `reason: "insufficient_credits"` when the script will not fit (`--force` overrides);
  - sends the previous/next scene text so intonation flows across scene cuts;
  - caches each scene clip: editing 1 scene re-spends credits on that scene only (`--no-cache` to force all).
- Speed is clamped to `0.7–1.2` for ElevenLabs.

## 4. No-TTS Visual-First Mode
If the user asks for a video without voiceover (e.g. *"tanpa TTS"*), skip `voice.mjs`, pass a simple `timings.json` with `scenes` boundaries and `words: []`, and render crisp visual cards/telemetry + ambient BGM + transition whoosh SFX!

## Narration Craft Tips
- Keep each scene narration **10–18 words** (3.5–5.5 seconds spoken); long-form videos allow 12–24 (max 30), see `long-form.md`.
- Write for the **ear**, not a textbook: short punchy clauses, natural pauses with commas/periods.
- Match visual beats to the exact timestamps printed in `audio/timings.json` (`scenes[i].startSec` .. `endSec`, plus `words[]`).
