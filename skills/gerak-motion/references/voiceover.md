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

## 3. ElevenLabs (Optional Premium Studio Voices + Exact Word Alignment)
If the user has a paid ElevenLabs API key, connect it once:
```bash
node <SKILL_DIR>/scripts/setup-elevenlabs.mjs --key "sk_..."
```
Or list their available voices and set a preferred voice:
```bash
node <SKILL_DIR>/scripts/setup-elevenlabs.mjs --list-voices
node <SKILL_DIR>/scripts/setup-elevenlabs.mjs --key "sk_..." --voice "VOICE_ID"
```
- Saved securely to `~/.gerak-motion/config.json` (mode `0600`).
- Uses `eleven_multilingual_v2` via `/with-timestamps` so Indonesian & English both sound natural with exact word timings.

## 4. No-TTS Visual-First Mode
If the user asks for a video without voiceover (e.g. *"tanpa TTS"*), skip `voice.mjs`, pass a simple `timings.json` with `scenes` boundaries and `words: []`, and render crisp visual cards/telemetry + ambient BGM + transition whoosh SFX!

## Narration Craft Tips
- Keep each scene narration **10–18 words** (3.5–5.5 seconds spoken).
- Write for the **ear**, not a textbook: short punchy clauses, natural pauses with commas/periods.
- Match visual beats to the exact timestamps printed in `audio/timings.json` (`scenes[i].startSec` .. `endSec`, plus `words[]`).
