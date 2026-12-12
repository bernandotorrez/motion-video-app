# Long-Form Playbook — Videos of 1–2, 3–5 and 7–10 Minutes

Read this whenever the chosen duration is **1 minute or longer**. Short videos (≤ 60 s) keep the single-file `onFrame` workflow in `SKILL.md`; long videos change three things: the script is built in **chapters**, the page is split into **chapter files**, and QA + render run **per chapter**.

## 1. Word Budget (STRICT)

Spoken pace: **~2.1 words/s (ID)**, **~2.5 words/s (EN)**. Each scene also adds ~0.6 s of breathing room (lead + tail pad), so more scenes = fewer words.

| Choice | `targetDurationSec` | Chapters | Scenes | Words (ID) | Words (EN) | Words / scene |
|---|---|---|---|---|---|---|
| 1–2 menit | `90` | 3–4 (incl. hook + outro) | 10–14 | 165–190 | 195–225 | 12–20 |
| 3–5 menit | `240` | 5–6 | 24–32 | 440–500 | 520–590 | 14–22 |
| 7–10 menit | `510` | 7–9 | 50–65 | 950–1060 | 1130–1250 | 15–24 |

- Keep any single scene **≤ 30 words** (≈ 14 s). A longer thought becomes 2 scenes with a visual change between them.
- After `voice.mjs`, `withinTarget` must be `true` (±15 %). If not, add/remove whole sentences, then re-run. Only the edited scenes are re-generated (clip cache), so fixing 3 scenes does not re-spend ElevenLabs credits on the other 57.

## 2. Story Structure (retention first)

```
hook (≤ 12 s: question / surprising number)        chapter "Pembuka"
roadmap (1 scene: "3 hal yang akan kamu pahami…")  chapter "Pembuka"
── per chapter ─────────────────────────────────────
  chapter card  (template "chapter-card", 4–6 s, numbered title)
  4–8 content scenes  (one idea each; end on a mini-payoff)
  mini recap or open loop to the next chapter (1 scene)
── end ─────────────────────────────────────────────
recap (3 key points as a checklist)                 chapter "Rangkuman"
outro / CTA (follow, comment question)              chapter "Rangkuman"
```

- Open a **curiosity loop** in the hook and close it in the last chapter.
- Every **3–5 s** something new must happen on screen (camera push, callout pin, counter, drawn arrow, new layer). A static frame for > 6 s is a QA failure in long form.
- Rotate **3–4 "worlds"** (backdrop sets) across chapters so a 10-minute video does not look like one long scene; keep the same style preset, fonts and palette throughout.

## 3. `script.json` for Long Form

```json
{
  "title": "Kenapa Langit Biru?",
  "language": "id",
  "provider": "elevenlabs",
  "model": "kualitas",
  "speed": 1.0,
  "targetDurationSec": 240,
  "scenes": [
    { "id": "hook", "chapter": "Pembuka", "narration": "…" },
    { "id": "roadmap", "chapter": "Pembuka", "narration": "…" },
    { "id": "ch1-card", "chapter": "Bab 1 — Cahaya Matahari", "template": "chapter-card", "narration": "Bab satu. Cahaya matahari." },
    { "id": "ch1-spektrum", "chapter": "Bab 1 — Cahaya Matahari", "narration": "…" }
  ]
}
```

- `chapter` → `timings.json.chapters[]` **and** `audio/chapters.txt` (YouTube chapter timestamps, starts at `00:00`). Hand `chapters.txt` to the user with the MP4.
- `template` → one renderer shared by many scenes (chapter cards, recap lists, quote cards).
- Optional per-scene `"voice"` for a second speaker (dialogue / interview). Use only voices of the same provider.

## 4. Page Architecture: Chapter Files + Scene Registry

One hand-written `onFrame` cannot hold 60 scenes (a 50-second page is already ~80 KB). Use the registry in `studio.js`:

```
gerak-videos/<slug>/
  index.html          # shell: fonts, shared CSS, #stage, #gerak-captions, script tags
  studio.js
  shared.js           # shared world builders / palette / helpers used by every chapter
  chapters/ch00-pembuka.js
  chapters/ch01-cahaya.js
  …
  audio/timings.json
```

`index.html` (body):

```html
<div id="stage"></div>
<div id="gerak-captions"></div>
<script src="studio.js"></script>
<script src="audio/timings.js"></script>        <!-- window.TIMINGS = {…}; written automatically by voice.mjs -->
<script src="shared.js"></script>
<script src="chapters/ch00-pembuka.js"></script>
<script src="chapters/ch01-cahaya.js"></script>
<script>
  GerakStudio.initScenes({ timings: TIMINGS, stage: '#stage', width: 1920, height: 1080, fps: 30, audioSrc: 'audio/voiceover.mp3' });
</script>
```

A chapter file registers each scene id (or template):

```js
GerakStudio.scene('ch1-spektrum', {
  mount(el, info) {
    // build DOM / SVG / canvas ONCE; info.scene has id, chapter, narration, durationSec
    el.innerHTML = Shared.world('sky-day') + `<h2 class="title">Spektrum Cahaya</h2>`;
  },
  frame(lt, info) {
    // lt = seconds since this scene started; info.p = 0..1 progress; info.words = this scene's words
    const k = GerakStudio.seg(lt, 0.2, 0.8); // eased 0..1 from 0.2 s to 1.0 s
    info.el.querySelector('.title').style.transform = `translateY(${(1 - k) * 40}px)`;
  },
});

GerakStudio.scene('chapter-card', {
  mount(el, info) { el.innerHTML = Shared.chapterCard(info.chapterIndex, info.scene.chapter); },
  frame(lt, info) { Shared.animateChapterCard(info.el, lt, info.dur); },
});
```

Rules:
- Same determinism rules as short form: everything is a pure function of `lt` / `t` (no CSS animations, timers or `Math.random`; use `GerakStudio.makeRng(seed)`).
- Only the active scene (and the outgoing one during the 0.35 s cross-fade) is displayed and driven, so seeking stays fast at 60+ scenes.
- Put repeated art (worlds, characters, chapter card, recap list) in `shared.js`; chapter files only hold what is unique to each scene.
- Build and QA **one chapter at a time**: write `ch01`, run QA for its scenes, fix, then move on. Do not write all chapters before the first QA.

## 5. QA per Chapter

```bash
node <SKILL_DIR>/scripts/render.mjs --html ./gerak-videos/<slug>/index.html --qa ./gerak-videos/<slug>/qa/ch01 \
  --timings ./gerak-videos/<slug>/audio/timings.json --qa-multi --scenes 3-9
```

- `--scenes` takes `3-9` or `3,5,9-12` (1-based, order of `timings.scenes`).
- Contact sheets are paged grids of 12 frames: `qa-sheet.png` or `qa-sheet-1.png`, `qa-sheet-2.png`, …
- Long-form extra checks: chapter card readable and numbered correctly; no two consecutive scenes look the same; captions never collide with lower-third titles.

## 6. Render

The same command as short form. Video is encoded in 60-second chunks: progress + ETA print on stderr, and if the render stops (sleep, crash, closed laptop) **re-run the exact same command** to continue from the last finished chunk. Chunks are discarded automatically when the page or its scripts changed.

Expected render time (depends on scene complexity): ~1–3 min per minute of video. Tell the user before starting a 7–10 minute render (e.g. *"Render ±15–30 menit, bisa ditinggal dulu."*). For runs over ~10 minutes, start it in the background if the agent supports that.

## 7. Delivery

- MP4 + interactive HTML preview, as usual.
- `audio/chapters.txt` — paste into the YouTube description for chapters.
- Mention total duration as `mm:ss` (`totalDuration` in the `voice.mjs` output).
