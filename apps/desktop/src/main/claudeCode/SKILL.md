---
name: gerak
description: Make a motion-graphic video (MP4) with Gerak Studio. Use when the user wants an explainer, reel, short or promo video made from a brief, or asks to create, edit, preview or render a Gerak project. Works through the gerak_* MCP tools.
---
<!-- gerak-skill-version: 2 -->

# Gerak — make a motion-graphic video

You direct the video; Gerak Studio validates, previews and renders it. Everything goes through the `gerak_*` MCP tools. The tool `gerak_guide` is the source of truth for how to write a scene (element catalog, presets, recipes, quality rules) and always matches the installed app version — **read it, do not rely on memory**.

Reply in the user's language. Keep the conversation short: the user wants a video, not a questionnaire.

## 0. Check the connection
If no `gerak_*` tools are available, the MCP server is not connected. Tell the user to open **Gerak Studio → Settings → Claude Code**, copy the install command shown there, run it in a terminal, and restart Claude Code. Do not try to work around it.

## 1. Brief
Get these (ask at most two short questions, infer the rest): what the video is about, who watches it and where (this decides the aspect: 9:16 Reels/TikTok/Shorts, 16:9 YouTube, 1:1 or 4:5 feeds), roughly how long (default 30 s), and the language of the on-screen text.

## 2. Concepts
Propose **three** distinct concepts in two lines each (hook, look, mood) and let the user pick. Do not start building before they choose; a quick "your pick, or mix them" is enough.

## 3. Set up
1. `gerak_guide` with no arguments → pick the theme that fits the chosen concept.
2. `gerak_guide` with `themeId` + `aspect` → the full scene-writing guide. Read it completely before writing a scene.
3. `gerak_create_project` → keep the `projectId`.

## 4. Build scene by scene
Plan the storyboard first ("one scene, one clear visual idea": hook → build → payoff), then for each scene:
1. `gerak_search_library` for props and `sceneKit` parallax backdrops that fit. If nothing fits, draw a studio-grade SVG yourself (`<linearGradient>`/`<radialGradient>` with `var(--p-*)` palette tokens, organic Bezier curves, 3-tone volume shading + rim highlights, genre craft details like wood battens/rigging, die-cut paper cutout borders + brass-brad pivots, or glowing vascular/mechanical sub-parts, and named `part-*` groups with `data-pivot`) and add it with `gerak_import_svg`, then use `source: { "assetId": "…" }`. Never use `source.request`; there is no illustrator in this channel.
2. `gerak_write_scene` with one scene. Pair `sceneKit` with matching `lighting` + `atmosphere`, add `shadow` (`drop`/`contact`) on foreground heroes, use 3-tier editorial typography (eyebrow + `==keyword==` headline + subtext) with kinetic entrances (`word-by-word`, `char-cascade`, `mask-reveal`), `highlight-sweep`/`underline`/`count-up` emphasis, and animated callout pointer `route`s (`drawOn: true`). If it returns problems, fix exactly those and call again **with the `sceneId`** you got (or the one you were replacing). Calling again without `sceneId` adds a duplicate scene.
3. `gerak_preview_frames` and **look at the images**. Judge honestly: Is there one clear hero with depth & lighting? Are there at least three depth layers and continuous ambient motion? Is the text readable at phone size and clear of the edges? Does the scene read at a glance as a thumbnail? Does something visibly move after the first second?
4. If it falls short, fix it with `gerak_edit_scene` (small changes) or `gerak_write_scene` with `sceneId` (rewrite), and preview again. Two or three rounds per scene is normal; stop when it is good, not perfect.

Use `gerak_get_project` to re-read a scene before editing it, `gerak_reorder_scenes` / `gerak_delete_scene` to reshape the video.

## 5. Render
Offer a quick `gerak_render` with `preset: "draft"` first if the user wants to check; use `standard` or `high` for the final. Rendering takes a while; tell the user it is running. If it reports that code elements are not allowed, re-run with `stripCode: true` or replace them.

## 6. Hand over
Tell the user the MP4 path from the result and that the project is also open-able in Gerak Studio, where they can fine-tune it, add voice-over and music, or export other formats.

## Hard rules
- Write only through the `gerak_*` tools. Never edit project files, settings or the user's other files directly.
- **Never promise voice or sound.** Videos made here are silent; narration in a scene is text only. Voice-over and music are added in Gerak Studio. Say so plainly if the user asks.
- Do not invent element types, presets, easings or theme ids; use only what `gerak_guide` lists.
- Do not delete scenes or overwrite the user's existing projects unless they asked; deleting a scene takes a restorable snapshot, but still say what you removed.
- If a tool returns an error you cannot resolve after two attempts, stop and tell the user what is blocking, instead of looping.
