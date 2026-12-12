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
| `--privacy` | `private` (default), `unlisted`, `public`. |
| `--publish-at` | Schedule, ISO 8601 in the future (`2027-01-05T19:00:00+07:00`); forces `private` until then. |
| `--made-for-kids` | **Required** `yes` / `no`: a legal declaration the user must answer. |
| `--category` | `27` Education (default), `28` Science & Tech, `24` Entertainment, `22` People & Blogs. |
| `--lang` | Sets title/audio language (`id`, `en`). |
| `--thumbnail` | `.png` / `.jpg`; a failure here does not undo the upload. |
| `--notify no` | Do not notify subscribers. |
| `--again` | Upload the same file + metadata again as a new video (normally refused). |

- Upload is resumable in 8 MB chunks with progress on stderr. If it stops, run the same command again: it continues where it stopped.
- Re-running a finished command returns `alreadyUploaded: true` instead of publishing a duplicate.
- Output: `videoId`, `url`, `studioUrl`, `privacyStatus`.
- **`lockedPrivate: true`**: YouTube keeps videos uploaded through personal (un-audited) API projects private. Tell the user to switch visibility in YouTube Studio (`studioUrl`), or apply for the YouTube API Services audit if they want direct public uploads.
- Check processing later: `youtube.mjs --check VIDEO_ID`. Thumbnail later: `youtube.mjs --set-thumbnail VIDEO_ID --thumbnail file.png`.
- Limits: about 100 uploads per day per Google Cloud project; on `quotaExceeded` try again the next day.
- Session expired (`needsLogin`): run `--login` again. Disconnect: `--logout`.

## Thumbnail and Description

- Thumbnail (16:9 videos): capture the strongest hook frame with `render.mjs --qa ./gerak-videos/<slug>/thumb --times "<sec>"` and use that PNG, or build a dedicated title frame. Vertical videos usually skip the custom thumbnail.
- Description: 2–3 sentence summary in the video's language, then the chapters (via `--chapters`), then 3–5 hashtags. Write it to `youtube-description.txt` so the user can read it before upload.
