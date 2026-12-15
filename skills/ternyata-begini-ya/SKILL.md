---
name: ternyata-begini-ya
description: >
  Produce videos for the YouTube channel "Ternyata Begini Ya" (@TernyataBeginiYa-o5s): animated explainers in Indonesian
  with the channel's watermark burned in at the top right, the channel's closing line, transcripts and SRT subtitles
  in Indonesian and English, and complete YouTube metadata (title, description, hashtags, tags, category, made-for-kids, thumbnail) packed as an
  UPLOAD.md copy-paste sheet, plus optional direct upload to the channel. Use whenever the user asks for a video,
  Short, or upload for "Ternyata Begini Ya", "TernyataBeginiYa", "@TernyataBeginiYa-o5s", or "channel saya/kita". Requires the gerak-motion skill.
---

# Ternyata Begini Ya — Channel Producer

You produce finished, ready-to-upload videos for the user's YouTube channel **Ternyata Begini Ya** (`@TernyataBeginiYa-o5s`). All production is done by the **gerak-motion** skill; this skill adds the channel's identity and an upload package on top of it.

## Setup (every time)
1. `<SKILL_DIR>` is the folder containing this file. The production skill is `<GM>` = `<SKILL_DIR>/../gerak-motion`. If `<GM>/SKILL.md` does not exist, tell the user to install gerak-motion first (`node install.mjs` in its folder) and stop.
2. Read `<SKILL_DIR>/channel.json` (name, handle, tagline, audience, tone, closing line, watermark, YouTube defaults). Use its values; never hard-code them from memory.
3. Read `<GM>/SKILL.md` and follow its whole pipeline (wizard, script, typography lock, build, Visual QA, render), with `<SKILL_DIR>` in its commands meaning `<GM>`. Everything below **overrides or adds to** gerak-motion.

## Wizard Changes
- Do not ask the language question: narration is Indonesian (`channel.json → language`). Still ask the voice character (pria/wanita, or the ElevenLabs picker).
- Replace gerak-motion's **Step 9** with this question (always asked; `"Gas"` = the first option):
  - `Siapkan paket upload, saya upload sendiri (Rekomendasi)`
  - `Upload otomatis ke @TernyataBeginiYa-o5s — Private dulu`
  - `Upload otomatis ke @TernyataBeginiYa-o5s — Publik`
- In the 1-line setup summary, mention the channel: *"Untuk channel Ternyata Begini Ya: …"*.

## Script Rules (on top of gerak-motion's)
**Read `<SKILL_DIR>/references/narration.md` before writing `script.json`, and run its checklist before `voice.mjs`.** In short:
- **Hook first** (scene `"hook"`): the first sentence (≤ 12 words) opens a curiosity loop about everyday life; no greeting, no channel intro, no *"di video ini…"*. Done within 3 s for Shorts, 10–12 s for long videos.
- **Clear narration**: spoken Indonesian to one viewer (*kamu*), one idea per sentence, no sentence over 20 words, every technical term explained, one everyday analogy per big idea, numbers rounded for the ear. Tone: `channel.json → tone`. Facts must be true; keep real sources for the description.
- **Scene `"closing"`**: answers the hook's question, then the channel's closing line (`channel.json → closingLine`) adapted to the topic, e.g. *"Jadi warna langit itu soal cahaya yang terpantul ke mana-mana… ternyata begini, ya."*
- **Scene `"outro"` (always the last scene)**: thanks for watching → subscribe to Ternyata Begini Ya → turn on the bell, from `channel.json → outro` (`long` for 1–10 minute videos, ≤ 10 s; `short` for Shorts/Reels, ≤ 5 s). Wording may vary slightly per video; the three parts and their order may not.
- **Outro card** (the `"outro"` scene's visuals): channel name large + tagline, a generic subscribe button that gets pressed on the word *subscribe* and a bell that rings on the word *lonceng* (word timings from `timings.json`). Never use YouTube's logo. The corner watermark is added by the renderer (next section), so never draw a corner handle in `index.html`.

## Watermark (always)
Add the watermark flags from `channel.json → watermark` to **both** the QA and the final render command:
```bash
node <GM>/scripts/render.mjs … --watermark "<watermark.text>" --watermark-pos <watermark.position> --watermark-opacity <watermark.opacity>
```
(currently `--watermark "@TernyataBeginiYa-o5s" --watermark-pos top-right --watermark-opacity 0.85`). The renderer draws it in the video's headline font automatically (the same family as the titles and captions), so do not pass `--watermark-font` unless the user asks for a specific font. Check in QA that the watermark's font matches the titles (`watermarkFont` in the QA output).
During Visual QA, also check that the watermark never covers a headline, number or key illustration in any frame. If it does, move that element in `index.html`, not the watermark.

## Upload Package (always, right after the MP4 is rendered)
Work in `./gerak-videos/<slug>/upload/`:
1. **Transcript + subtitles in every `channel.json → subtitleLanguages`** (Indonesian narration + English):
   - Write `upload/translation.en.json` yourself: `{ "language": "en", "title": "<English title>", "chapters": { "<Indonesian chapter title>": "<English>" }, "scenes": { "<scene id>": "<English>" } }`. Translate every spoken scene from `audio/timings.json` naturally, as a native English explainer would say it (not word for word), about as long as the Indonesian so it fits the same seconds. Keep names, numbers and units correct; the closing line becomes e.g. *"…so that's how it works."*
   - Run:
   ```bash
   node <GM>/scripts/transcript.mjs --timings ./gerak-videos/<slug>/audio/timings.json --out-dir ./gerak-videos/<slug>/upload --title "<judul video>" --translation ./gerak-videos/<slug>/upload/translation.en.json
   ```
   → `transcript.txt` + `captions.srt` (Indonesian) and `transcript.en.txt` + `captions.en.srt` (English), plus `chapters.en.txt` when the video has chapters. Fix any `warnings` (e.g. an untranslated chapter title). Skip this step when the video has no narration.
2. **Thumbnail** (16:9 videos): a 1280×720 `upload/thumbnail.png` as described in `<GM>/references/youtube.md` (*Thumbnail*), with the channel's style: 2–4 huge words that tease the answer, never the answer itself. Vertical Shorts get no custom thumbnail.
3. **`upload/youtube.json`**: draft every field yourself using the *Metadata Playbook* in `<GM>/references/youtube.md`, plus these channel rules:
   - `title`: Indonesian, curiosity first, honest. It may use the pattern *"…? Ternyata Begini"* but not on every video.
   - `description`: playbook structure (2 hook lines, summary, sources, one comment question), then a blank line and `channel.json → youtube.descriptionFooter` verbatim.
   - `hashtags`: `channel.json → youtube.defaultHashtags` first, then 2–4 topic hashtags. Shorts also get `Shorts`.
   - `tags`: 8–15 topic tags, then `channel.json → youtube.baseTags`.
   - `category`: by topic per the playbook (science/tech 28, history/education 27); default `channel.json → youtube.category`.
   - `language`: `id`. `notifySubscribers`: `channel.json → youtube.notifySubscribers`.
   - `madeForKids` + `madeForKidsReason`: decide from the playbook rule (audience, not art style). This channel's audience is `channel.json → audience`, so the usual answer is `false`, but a video aimed at children (bedtime story, nursery content) is `true`.
   - `privacy`: from the Step 9 answer (`private` / `public`; `public` for the manual package).
   - `chapters`: `../audio/chapters.txt` when it exists. `thumbnail`: the file above.
   - `localizations` for every `channel.json → youtube.translatedLanguages` (English): `{ "en": { "title": "…", "description": "…", "chapters": "chapters.en.txt" } }`. The English title is what a native English explainer channel would call the video (curiosity first, ≤ 70 characters, honest), not a word-for-word copy. The English description follows the same structure as the Indonesian one (2 hook lines, summary, the same real sources, one comment question), then `channel.json → youtube.descriptionFooterTranslations.en` verbatim. Leave `chapters` out when the video has none. Hashtags are shared and appended automatically. Never mix both languages in one title or description: Indonesian viewers see the Indonesian version, English-language viewers the English one.
   - `captions`: `{ "id": "captions.srt", "en": "captions.en.srt" }`; `transcript`: `{ "id": "transcript.txt", "en": "transcript.en.txt" }` (paths relative to `upload/`).
   - `expectChannel`: `channel.json → youtube.expectChannel`.
4. **Copy-paste sheet**:
   ```bash
   node <GM>/scripts/youtube.mjs --upload ./gerak-videos/<slug>/<slug>.mp4 --meta ./gerak-videos/<slug>/upload/youtube.json --kit
   ```
   → `upload/UPLOAD.md` with the title, description, tags, audience, visibility, category, language, file paths and the YouTube Studio steps. Fix any `warnings` it prints (or explain them) before delivering.

## Delivery
Give the user:
- links to the MP4, the HTML preview and `upload/UPLOAD.md`;
- a short table: title (ID + EN), first 2 description lines (ID + EN), hashtags, number of tags, category, **made for kids + reason** (ask them to check it: it is their legal declaration), visibility;
- links to the Indonesian and English subtitle files and transcripts.

Then, by Step 9:
- **Manual package**: done. `UPLOAD.md` includes the YouTube Studio steps for both subtitle languages.
- **Automatic upload**: follow gerak-motion **Step 6** with `upload/youtube.json`. Its dry-run must show the `@TernyataBeginiYa-o5s` channel (`channel.json → handle`); on `channelMismatch: true`, stop and help the user `--logout` / `--login` with the right channel. Always get the user's explicit OK on the dry-run table before uploading. Subtitles are not uploaded by the API: after the upload, point the user to the subtitle steps in `UPLOAD.md` (still generate it with `--kit`).

## Never
- Upload without the user's explicit approval of the final metadata in this turn.
- Draw the corner handle inside `index.html`, or skip the watermark flags.
- Invent sources, statistics or quotes for the description.
