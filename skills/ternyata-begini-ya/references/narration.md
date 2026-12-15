# Narration Playbook — Ternyata Begini Ya

Read this before writing `script.json`. It decides whether people keep watching. The video's whole story fits one line: **a question people have about everyday life → a clear, surprising answer → "…ternyata begini, ya."**

Word budgets and scene counts still come from gerak-motion (`SKILL.md` Step 1 and `references/long-form.md`). The closing and outro scenes count toward them.

## 1. Voice: How the Narrator Talks

- **Talk to one person**, as *kamu*. Like a smart friend explaining over coffee, not a teacher or a news anchor.
- **Spoken Indonesian, not written Indonesian.** Natural particles are fine in small doses (*kok, sih, lho, ternyata, nah*), but at most one per sentence. No slang that ages fast.
- **One idea per sentence. Most sentences 6–14 words; never more than 20.** Read every scene aloud in your head: if you would need a breath in the middle, split it.
- **Vary the rhythm**: a short punchy sentence after two longer ones lands harder. *"Dan itu bukan kebetulan."*
- **Concrete before abstract.** Start from something the viewer has seen (gorengan, macet, hujan sore, HP panas, motor), then the science. Prefer one strong analogy per idea over a list of facts.
- **Every technical word gets explained in the same breath**: *"hamburan Rayleigh, alias cahaya yang terpantul ke segala arah."* If it does not need a name, do not name it.
- **Numbers the ear can hold**: *"sekitar tiga ratus ribu kilometer per detik"*, not *"299.792 km/s"*. At most one number per sentence, and write numbers the way the TTS should say them.
- **Cut filler**: *pada dasarnya, jadi begini, seperti yang kita ketahui, di video kali ini, oke guys*. Every sentence must earn its seconds.
- **True and fair.** No invented facts, quotes or statistics. When science is still unsure, say so plainly (*"para ilmuwan masih berdebat, tapi…"*).

## 2. Hook: the First 3–10 Seconds

The hook is scene 1 (`"id": "hook"`). Its job: make the viewer need the answer.

**Rules**
- The **first sentence is ≤ 12 words** and is the hook itself. No greeting, no channel name, no *"di video ini kita akan membahas…"*.
- **Open a curiosity loop**: ask or claim something whose answer comes later, and hint that the answer is not what they expect.
- **Second sentence raises the stakes or the promise** (why it matters, or a hint of the twist), still short.
- Shorts: the hook is done within **3 seconds**. Long videos: within **10–12 seconds**.
- The first frame of the animation must already show the hook's subject, so the picture and the question land together.

**Hook patterns (pick the strongest for the topic, vary between videos)**

| Pattern | Example |
|---|---|
| Everyday "kenapa" everyone has noticed | *"Pernah nggak, kamu sadar kalau es batu selalu mengapung? Padahal seharusnya tenggelam."* |
| Common belief, then a twist | *"Kebanyakan orang mengira langit biru karena memantulkan laut. Ternyata salah besar."* |
| Surprising number | *"Setiap detik, Matahari kehilangan sekitar empat juta ton massanya. Ke mana perginya?"* |
| "What if" stakes | *"Kalau selembar kertas bisa dilipat 42 kali, tebalnya sampai ke Bulan."* |
| Mystery in plain sight | *"Coba raba keyboard laptopmu. Huruf F dan J punya garis timbul kecil. Buat apa?"* |

**Weak hooks to avoid**: *"Halo semuanya, kembali lagi di…"*, *"Hari ini kita akan belajar tentang…"*, *"Tahukah kamu?"* on its own, or a hook that gives the answer away.

## 3. Body: Keep Them Watching

- **Answer in layers**, not all at once: first the simple picture, then the *"tapi ada yang aneh…"* twist, then the real reason.
- **Small payoff every 20–40 seconds** (a fact that clicks, a visual reveal), and an open question that pulls into the next part: *"Tapi itu baru setengah ceritanya."*
- **One analogy per big idea**, from Indonesian daily life where it fits.
- **Signpost long videos** in one short line per chapter: *"Pertama, kita lihat dulu…"*. Use the roadmap and recap from `long-form.md`.
- The narration names what is on screen at that moment, so the viewer never has to choose between listening and looking.

## 4. Closing and Outro: the Last Two Scenes (always)

**Scene `"closing"`** pays off the hook's loop in one or two sentences, then the channel's closing line from `channel.json → closingLine`, adapted to the topic:
> *"Jadi warna biru itu cuma cahaya yang paling gampang terpantul ke mana-mana… ternyata begini, ya."*

Long videos may put a one-line comment question just before it: *"Menurut kamu, fakta mana yang paling bikin kaget? Tulis di komentar."*

**Scene `"outro"`** says thank you and asks to subscribe and turn on the bell. Start from `channel.json → outro` and keep its three parts in this order: **thanks → subscribe to Ternyata Begini Ya → turn on the bell (with the reason)**. You may vary the wording a little from video to video so it does not sound recorded.

| Format | Length | Example |
|---|---|---|
| Video 1–10 minutes | 8–10 s, 16–21 words | *"Terima kasih sudah nonton sampai habis! Suka penjelasan kayak gini? Subscribe Ternyata Begini Ya, dan nyalakan loncengnya biar nggak ketinggalan."* |
| Short / Reels (≤ 60 s) | ≤ 5 s, ≤ 8 words | *"Makasih udah nonton! Subscribe dan nyalakan loncengnya!"* |

Rules:
- The outro comes **after** the payoff, never before it, and never in the middle of a Short.
- No begging or guilt (*"tolong banget subscribe…"*). One clear ask, said warmly.
- English translations (`translation.en.json`) of these scenes use `channel.json → outro.en` / `outro.shortEn` as the base.

## 5. Outro Card Visuals (scene `"outro"`)

- In the video's own style preset: the channel name **Ternyata Begini Ya** large, the tagline under it.
- A **subscribe button** (a rounded red pill with the word *SUBSCRIBE*) and a **bell icon**. Draw them generically: never use YouTube's logo or a copied YouTube UI.
- Sync them to the narration with the word timings in `audio/timings.json`: the button pops in and gets "pressed" (turns grey, *SUBSCRIBED*) on the word *subscribe*; the bell swings and rings on the word *lonceng*.
- Keep the corner watermark area clear; the renderer adds the handle there.
- Long videos: leave the last ~5 seconds calm (no new text in the lower half), so YouTube end-screen elements can be added there later.

## 6. Checklist Before Running `voice.mjs`

- [ ] First sentence ≤ 12 words, opens a loop, no greeting or channel intro.
- [ ] Each scene = one idea; no sentence over 20 words; every technical term explained.
- [ ] At least one concrete everyday analogy; numbers rounded for the ear.
- [ ] The hook's question is answered clearly in `"closing"`, which ends with the closing line.
- [ ] `"outro"`: thanks → subscribe to Ternyata Begini Ya → bell, at the right length for the format.
- [ ] Total words inside the gerak-motion budget for the chosen duration, outro included.
- [ ] After `voice.mjs`, check `timings.json`: the outro's words *subscribe* and *lonceng* are there (the outro card syncs to them), and the duration is `withinTarget`.
