# YouTube Upload — `scripts/youtube.mjs`

Uploads the finished MP4 straight to the user's own channel through the YouTube Data API v3 (no third-party relay). The user signs in with Google in their own browser; the agent never sees a password. Tokens are stored in `~/.gerak-motion/youtube.json` (mode `0600`).

## One-Time Setup (the user does steps 1–4 in their browser)

`node <SKILL_DIR>/scripts/youtube.mjs --status` prints `configured` / `connected` and, when not configured, this guide as `setupGuide`:

1. **console.cloud.google.com** → create a project (e.g. "Gerak Upload").
2. **APIs & Services → Library** → enable **YouTube Data API v3**.
3. **Google Auth Platform → Branding**: app name + email. **Audience**: External, add their own Google email as a **Test user**.
4. **Clients → Create client → Desktop app** → Create → **Download JSON**.
5. Agent runs `youtube.mjs --setup --client-secret "<path to the downloaded JSON>"`.
6. Agent runs `youtube.mjs --login`: the user's default browser opens Google sign-in; they choose the channel's Google account and allow access. Google shows an "app isn't verified" screen for personal projects: **Advanced → Go to <app name>** is expected. The command waits up to 5 minutes; run it in the background when the agent supports that and tell the user to finish in the browser.

Creating the Google Cloud project, the OAuth client and signing in are the user's own steps. Guide them; never fill those forms or sign in for them.

## Upload

Normal flow: write `youtube.json` (see *Metadata Playbook* below), preview, get approval, upload:

```bash
node <SKILL_DIR>/scripts/youtube.mjs --upload ./gerak-videos/<slug>/<slug>.mp4 --meta ./gerak-videos/<slug>/youtube.json --dry-run
node <SKILL_DIR>/scripts/youtube.mjs --upload ./gerak-videos/<slug>/<slug>.mp4 --meta ./gerak-videos/<slug>/youtube.json
```

The same fields as flags (flags override `youtube.json`):

```bash
node <SKILL_DIR>/scripts/youtube.mjs --upload ./gerak-videos/<slug>/<slug>.mp4 \
  --title "Kenapa Langit Biru? Penjelasan Lengkap" \
  --description-file ./gerak-videos/<slug>/youtube-description.txt \
  --chapters ./gerak-videos/<slug>/audio/chapters.txt \
  --tags "sains,fisika,edukasi" --category 27 --lang id \
  --privacy private --made-for-kids no \
  --thumbnail ./gerak-videos/<slug>/thumbnail.png
```

| Flag | Notes |
|---|---|
| `--title` | Required, max 100 characters; `<` `>` are removed. |
| `--description` / `--description-file` | Max 5000 bytes. `--chapters` appends `chapters.txt` (YouTube needs ≥ 3 timestamps starting at `00:00` to show chapters). |
| `--tags` | Comma-separated; trimmed to YouTube's 500-character total. |
| `--hashtags` | Comma-separated; appended to the description as `#a #b #c`. |
| `--meta` | `youtube.json` with all fields; `--dry-run` prints the result without uploading. |
| `--privacy` | `private` (default), `unlisted`, `public`. |
| `--publish-at` | Schedule, ISO 8601 in the future (`2027-01-05T19:00:00+07:00`); forces `private` until then. |
| `--made-for-kids` | **Required** `yes` / `no`: a legal declaration the user must answer. |
| `--category` | `27` Education (default), `28` Science & Tech, `24` Entertainment, `22` People & Blogs. |
| `--lang` | Sets title/audio language (`id`, `en`). |
| `--thumbnail` | `.png` / `.jpg`; a failure here does not undo the upload. |
| `--notify no` | Do not notify subscribers. |
| `--again` | Upload the same file + metadata again as a new video (normally refused). |
| `--expect-channel @Handle` | Refuse to upload unless the signed-in channel has this handle (dry-run warns with `channelMismatch: true`). |
| `--kit [UPLOAD.md]` | Instead of uploading, write a copy-paste sheet for YouTube Studio (title, description, tags, audience, visibility, category, language, files, steps). Needs no Google login. Default path: next to `youtube.json`. |

- Upload is resumable in 8 MB chunks with progress on stderr. If it stops, run the same command again: it continues where it stopped.
- Re-running a finished command returns `alreadyUploaded: true` instead of publishing a duplicate.
- Output: `videoId`, `url`, `studioUrl`, `privacyStatus`.
- **`lockedPrivate: true`**: YouTube keeps videos uploaded through personal (un-audited) API projects private. Tell the user to switch visibility in YouTube Studio (`studioUrl`), or apply for the YouTube API Services audit if they want direct public uploads.
- Check processing later: `youtube.mjs --check VIDEO_ID`. Thumbnail later: `youtube.mjs --set-thumbnail VIDEO_ID --thumbnail file.png`.
- Limits: about 100 uploads per day per Google Cloud project; on `quotaExceeded` try again the next day.
- Session expired (`needsLogin`): run `--login` again. Disconnect: `--logout`.

## Metadata Playbook — Claude Drafts Everything, the User Approves

Write `./gerak-videos/<slug>/youtube.json` yourself from `script.json` (topic, narration, chapters, language, style). Do not ask the user to write any of it.

```json
{
  "title": "Kenapa Langit Biru? Ternyata Ini Rahasianya",
  "description": "Kenapa langit siang biru tapi senja jingga? …\n\nSumber: …\n\nKamu paling penasaran warna langit di planet mana? Tulis di komentar!",
  "hashtags": ["sains", "langitbiru", "edukasi"],
  "tags": ["kenapa langit biru", "hamburan rayleigh", "sains populer", "why is the sky blue"],
  "category": 28,
  "language": "id",
  "madeForKids": false,
  "madeForKidsReason": "Penjelasan fisika untuk remaja & dewasa; bukan lagu/cerita/mainan anak.",
  "privacy": "private",
  "thumbnail": "thumbnail.png",
  "chapters": "audio/chapters.txt",
  "localizations": {
    "en": { "title": "Why Is the Sky Blue? Here's the Answer", "description": "…", "chapters": "audio/chapters.en.txt" }
  },
  "captions": "audio/captions.srt",
  "transcript": "audio/transcript.txt",
  "expectChannel": "@NamaChannel"
}
```

`localizations` (optional) adds a translated title + description per language: YouTube shows them to viewers whose YouTube language matches, while the video keeps `language` as its original (which is then required). Each one gets the same chapters/hashtags treatment as the main description (`chapters` points to a translated `chapters.<lang>.txt` from `transcript.mjs --translation`). They are part of the automatic upload (`part=localizations`, same `youtube.upload` access) and get their own copy-paste blocks and YouTube Studio steps in `--kit`. Write them as a native speaker would title the video, not word for word; never put two languages in one title.

`captions` / `transcript` come from `scripts/transcript.mjs` and are listed in the manual upload sheet. Either one file (a string, in the video's language) or one per language: `"captions": { "id": "captions.srt", "en": "captions.en.srt" }`; the sheet then gives the YouTube Studio steps for each language. Subtitles are always added in YouTube Studio, also after an automatic upload (the API would need full channel-management access). `expectChannel` (optional) makes the upload refuse any other channel than that handle, which matters when one Google account owns several channels.

Paths are relative to `youtube.json`. Upload with `youtube.mjs --upload <mp4> --meta youtube.json`; any CLI flag overrides the file. Chapters and hashtags are appended to the description automatically (hashtags are de-duplicated, `#` added, spaces removed).

### Title
- Same language as the narration. Main keyword in the first ~40 characters; keep it ≤ 70 characters so search results do not cut it (hard limit 100).
- Clear promise + curiosity, and it must be true to the video. No fake claims, no all-caps sentence, at most 1 emoji.
- Patterns: `Kenapa <X>? <Jawaban singkat yang bikin penasaran>` · `Cara Kerja <X> dalam <N> Menit` · `Sejarah <X>: <Momen kunci>` · `<Angka mengejutkan> — <Topik>`.
- Shorts (vertical, ≤ 3 minutes): ≤ 40 characters, hook-first.

### Description
1. **First 2 lines (~150 characters)**: hook + main keyword. This is what shows in search and above "…more".
2. **2–4 sentences** on what the viewer will learn, in plain words.
3. **Chapters**: appended automatically from `chapters.txt` (long videos).
4. **Sources**: for science, history, health or statistics, list the real sources the script relied on. Never invent a source; if you cannot name a real one, leave the line out.
5. **One question** to invite comments.
6. **Hashtags**: 3–5 in `hashtags` (the first 3 show above the title). Shorts add `Shorts`.
- Optional honesty line when the narration is synthetic: `Narasi menggunakan suara AI.`
- Under 5000 bytes. No `<` `>`.

### Tags
8–15 tags, ≤ 500 characters total: the exact topic phrase, 2–3 related phrases, 1–2 broader terms, common alternative spellings, and the English phrase when the topic is searched in English too.

### Category (`category`)
| Content | Id |
|---|---|
| Science, technology, how machines work | `28` |
| Education, history, documentary, lessons | `27` |
| Story, comedy, character skits | `24` |
| Brand / product / announcement | `22` |

### Made for Kids (`madeForKids`) — Claude proposes, the user decides
This is a legal declaration (COPPA). Decide from the **intended audience**, not the art style: a cute cartoon about inflation is **not** made for kids; a bedtime story in any style is.
- `true` when children (under 13) are the primary audience: nursery rhymes, songs or stories for kids, alphabet/counting/colors lessons, toys or kid characters, simple language aimed at young children, play-pretend.
- `false` when the audience is teens/adults or general: science and history explainers, documentaries, product or business videos, news, finance, health.
- Unclear (e.g. a playful explainer for "semua umur" in `cute-cartoon` or `knitted-wool` style): ask one question with your recommendation first.
- Always fill `madeForKidsReason` with one sentence and show it in the confirmation. If `true`, tell the user what changes: comments and personalized ads are turned off for that video.

### Privacy and Schedule
Recommend `private` for the first upload so the user can check it in YouTube Studio; use `unlisted` / `public` / `publishAt` only when the user chose it.

### Thumbnail (16:9 videos)
- 1280×720 PNG/JPG, keep it under 2 MB.
- Build `thumbnail.html` from the same style kit and `shared.js`: hero illustration + 2–4 huge words (not the full title) + high contrast, readable at phone size. Capture it with `render.mjs --html thumbnail.html --qa ./thumb --times 0 --width 1280 --height 720` and point `thumbnail` at the PNG.
- Vertical Shorts: skip the custom thumbnail.

### AI / Synthetic Content
Animated explainers are clearly not real footage, so YouTube's "altered or synthetic content" disclosure is normally not needed. If the narration clones a real, identifiable person's voice, or a scene could be mistaken for real footage, tell the user to tick that disclosure in YouTube Studio.

### Confirmation (always, before uploading)
Run `youtube.mjs --upload <mp4> --meta youtube.json --dry-run` and show the user its output as a short table: channel, title, description (first lines + chapters count + hashtags), tags, category, language, translated titles/descriptions (`translations`), privacy/schedule, **made for kids + reason**, thumbnail. Ask one question: `Upload sekarang` / `Ubah dulu`. Edit `youtube.json` on any change and dry-run again.
