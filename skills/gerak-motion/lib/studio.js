/**
 * Gerak Motion Studio Runtime (studio.js)
 * Deterministic frame-accurate motion graphics runtime for HTML5 + SVG + Canvas.
 * Supports BOTH interactive browser preview (with Play/Pause + Audio + Scrubber)
 * AND headless frame-by-frame MP4 capture via window.__GERAK_SEEK__(t).
 */
(function () {
  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => (b === a ? 0 : clamp((v - a) / (b - a)));

  const ease = {
    linear: (t) => clamp(t),
    outCubic: (t) => 1 - Math.pow(1 - clamp(t), 3),
    inCubic: (t) => Math.pow(clamp(t), 3),
    inOutCubic: (t) => {
      const x = clamp(t);
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    },
    outExpo: (t) => {
      const x = clamp(t);
      return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
    },
    outQuart: (t) => 1 - Math.pow(1 - clamp(t), 4),
    outBack: (t, s = 1.55) => {
      const x = clamp(t) - 1;
      return 1 + (s + 1) * x * x * x + s * x * x;
    },
    spring: (t, damping = 6.2, freq = 10.5) => {
      const x = clamp(t);
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      return 1 - Math.exp(-damping * x) * Math.cos(freq * x);
    },
  };

  /** Segment progress [0..1] for an event starting at `start` sec with length `dur` sec. */
  function seg(t, start, dur = 0.6, fn = ease.outExpo) {
    return fn(invLerp(start, start + dur, t));
  }

  /** Smooth fade-in then fade-out envelope for a scene or element. */
  function windowEnv(t, start, end, fadeIn = 0.4, fadeOut = 0.35) {
    if (t < start || t > end) return 0;
    const a = fadeIn > 0 ? ease.outCubic(invLerp(start, start + fadeIn, t)) : 1;
    const b = fadeOut > 0 ? ease.outCubic(invLerp(end, end - fadeOut, t)) : 1;
    return Math.min(a, b);
  }

  /** Deterministic seeded PRNG (mulberry32). */
  function makeRng(seed = 42) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let r = Math.imul(s ^ (s >>> 15), 1 | s);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Injects 4 deterministic SVG hand-drawn boil filters (#boil-0..3) into the document. */
  function ensureBoilFilters(scale = 2.2) {
    if (document.getElementById('gerak-boil-defs')) return;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.id = 'gerak-boil-defs';
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.style.pointerEvents = 'none';
    const defs = document.createElementNS(ns, 'defs');
    for (let i = 0; i < 4; i++) {
      const f = document.createElementNS(ns, 'filter');
      f.id = `boil-${i}`;
      f.setAttribute('x', '-8%');
      f.setAttribute('y', '-8%');
      f.setAttribute('width', '116%');
      f.setAttribute('height', '116%');
      const turb = document.createElementNS(ns, 'feTurbulence');
      turb.setAttribute('type', 'fractalNoise');
      turb.setAttribute('baseFrequency', '0.022');
      turb.setAttribute('numOctaves', '2');
      turb.setAttribute('seed', String(i * 19 + 7));
      turb.setAttribute('result', 'noise');
      const disp = document.createElementNS(ns, 'feDisplacementMap');
      disp.setAttribute('in', 'SourceGraphic');
      disp.setAttribute('in2', 'noise');
      disp.setAttribute('scale', String(scale));
      disp.setAttribute('xChannelSelector', 'R');
      disp.setAttribute('yChannelSelector', 'G');
      f.appendChild(turb);
      f.appendChild(disp);
      defs.appendChild(f);
    }
    svg.appendChild(defs);
    document.body.appendChild(svg);
  }

  /** Apply deterministic 6 fps hand-drawn line boil to all `.boil` elements. */
  function updateBoil(t, fps = 6) {
    const idx = Math.floor(Math.max(0, t) * fps) % 4;
    const filterVal = `url(#boil-${idx})`;
    document.querySelectorAll('.boil').forEach((el) => {
      el.style.filter = filterVal;
    });
  }

  /** Draw an SVG path/circle/line progressively using pathLength="1" or real length. */
  function drawPath(el, progress) {
    if (!el) return;
    const p = clamp(progress);
    let len = Number(el.dataset.gerakLen);
    if (!len) {
      len = typeof el.getTotalLength === 'function' ? el.getTotalLength() : 1000;
      el.dataset.gerakLen = String(len);
    }
    el.style.strokeDasharray = String(len);
    el.style.strokeDashoffset = String(len * (1 - p));
    el.style.opacity = p <= 0.001 ? '0' : '1';
  }

  /** Seamless horizontal parallax strip translation. */
  function scrollStrip(el, speedPxPerSec, t, loopWidth) {
    if (!el) return;
    const x = -(((t * speedPxPerSec) % loopWidth) + loopWidth) % loopWidth;
    el.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
  }

  /**
   * 2-Tone Active-Word Kinetic Captions (explainer style).
   * Groups words into punchy 2-3 word beats so captions NEVER clutter the frame.
   */
  function buildCaptionCues(words, maxWords = 3) {
    if (!Array.isArray(words) || words.length === 0) return [];
    const cues = [];
    let bucket = [];
    const flush = () => {
      if (!bucket.length) return;
      cues.push({
        start: bucket[0].start,
        end: bucket[bucket.length - 1].end,
        words: bucket,
      });
      bucket = [];
    };
    for (const w of words) {
      const prev = bucket[bucket.length - 1];
      const gap = prev ? w.start - prev.end : 0;
      const endsSentence = prev ? /[.!?]$/.test(prev.word) : false;
      const endsClause = prev && bucket.length >= 2 ? /[,;:]$/.test(prev.word) : false;
      const totalChars = bucket.reduce((a, b) => a + b.word.length + 1, 0) + w.word.length;
      if (bucket.length >= maxWords || totalChars > 24 || (bucket.length > 0 && (gap > 0.42 || endsSentence || endsClause))) {
        flush();
      }
      bucket.push(w);
    }
    flush();
    return cues;
  }

  function renderCaptions(container, cues, t) {
    if (!container) return;
    const cue = cues.find((c) => t >= c.start - 0.04 && t <= c.end + 0.14);
    if (!cue) {
      container.innerHTML = '';
      container.style.opacity = '0';
      return;
    }
    const pop = ease.outBack(invLerp(cue.start - 0.04, cue.start + 0.14, t), 1.3);
    const fadeOut = t > cue.end ? 1 - invLerp(cue.end, cue.end + 0.14, t) : 1;
    container.style.opacity = String(clamp(pop * fadeOut));
    container.style.transform = `translateY(${((1 - clamp(pop)) * 10).toFixed(1)}px) scale(${(0.95 + 0.05 * clamp(pop)).toFixed(4)})`;

    let html = '';
    for (const w of cue.words) {
      const active = t >= w.start - 0.03 && t <= w.end + 0.05;
      const spoken = t > w.end + 0.05;
      const cls = active ? 'cap-word is-active' : spoken ? 'cap-word is-spoken' : 'cap-word is-upcoming';
      html += `<span class="${cls}">${w.word.replace(/</g, '&lt;')}</span> `;
    }
    if (container.dataset.lastHtml !== html) {
      container.innerHTML = html;
      container.dataset.lastHtml = html;
    }
  }

  /**
   * Main bootstrapper called by each generated video HTML:
   *   GerakStudio.init({ duration, fps, width, height, timings, boilScale, onFrame })
   */
  // Prepended to <head> so the page's own CSS overrides any of it.
  // Caption rows are usually flex containers, which drop the literal spaces between word spans,
  // so each word keeps a small margin. The rest is a readable lower-third fallback for pages that
  // forget to style #gerak-captions, which otherwise render as tiny black text in the top-left.
  function ensureBaseStyles() {
    if (document.getElementById('gerak-base-styles')) return;
    const style = document.createElement('style');
    style.id = 'gerak-base-styles';
    style.textContent = [
      ':where(#gerak-captions){position:absolute;left:6%;right:6%;bottom:12%;z-index:50;pointer-events:none;',
      'display:flex;flex-wrap:wrap;justify-content:center;gap:0 0.24em;',
      'text-align:center;font-size:5.4vmin;font-weight:800;line-height:1.15;color:#fff;',
      'text-shadow:0 0.06em 0.18em rgba(0,0,0,.65),0 0 0.04em rgba(0,0,0,.9)}',
      ':where(#gerak-captions .cap-word){display:inline-block}',
      ':where(#gerak-captions .cap-word.is-active){color:var(--cap-accent,#ffd23f)}',
    ].join('');
    document.head.prepend(style);
  }

  function init(config) {
    ensureBaseStyles();
    const duration = Number(config.duration || 16);
    const fps = Number(config.fps || 30);
    const boilScale = config.boilScale ?? 2.0;
    const cues = buildCaptionCues(config.words || [], config.maxCaptionWords || 3);
    const captionEl = document.getElementById('gerak-captions');
    const isCapture = new URLSearchParams(location.search).get('capture') === '1';

    ensureBoilFilters(boilScale);

    function seek(t) {
      const clamped = clamp(t, 0, duration);
      updateBoil(clamped, 6);
      if (typeof config.onFrame === 'function') {
        config.onFrame(clamped, { duration, fps, progress: duration > 0 ? clamped / duration : 0 });
      }
      renderCaptions(captionEl, cues, clamped);
    }

    window.__GERAK_META__ = { duration, fps, width: config.width, height: config.height };
    window.__GERAK_SEEK__ = seek;
    window.__GERAK_READY__ = document.fonts ? document.fonts.ready.then(() => { seek(0); return true; }) : Promise.resolve(true);

    seek(0);

    // Interactive browser preview HUD (hidden automatically in ?capture=1 headless export)
    if (!isCapture) {
      mountPreviewControls({ duration, seek, audioSrc: config.audioSrc });
    }
  }

  /**
   * Long-form scene registry for 1–10 minute videos, where one hand-written onFrame no longer fits.
   * Chapter files (chapters/ch01.js, …) register a renderer per scene id, or per `template` shared by
   * many scenes (chapter cards, recap lists):
   *   GerakStudio.scene('hook', { mount(el, info) { el.innerHTML = '…' }, frame(lt, info) { … } })
   *   GerakStudio.scene('chapter-card', { … })   // used by every scene with "template": "chapter-card"
   * then the page calls GerakStudio.initScenes({ timings: TIMINGS, stage: '#stage', width, height }).
   * Only the active scene (plus the outgoing one during the cross-fade) is displayed and driven,
   * so a 60-scene page seeks as fast as a 5-scene one. frame() receives scene-local seconds `lt`
   * and info { t, dur, p (0..1), scene, index, el, words, chapterIndex, chapterScene, isOutgoing }.
   */
  const sceneDefs = new Map();
  function scene(key, def) {
    sceneDefs.set(key, def);
    return def;
  }

  function initScenes(config) {
    const timings = config.timings || {};
    const scenes = timings.scenes || [];
    const stage = typeof config.stage === 'string' ? document.querySelector(config.stage) : config.stage;
    if (!stage) throw new Error('GerakStudio.initScenes: stage element not found');
    const xfade = Math.max(0, config.transitionSec ?? 0.35);
    const allWords = config.words || timings.words || [];

    const chapterTitles = [];
    const items = scenes.map((sc, index) => {
      const def = sceneDefs.get(sc.id) || (sc.template && sceneDefs.get(sc.template)) || sceneDefs.get('*');
      if (!def) {
        throw new Error(`GerakStudio: no scene registered for "${sc.id}"${sc.template ? ` or template "${sc.template}"` : ''}`);
      }
      if (sc.chapter && chapterTitles[chapterTitles.length - 1] !== sc.chapter) chapterTitles.push(sc.chapter);
      const el = document.createElement('section');
      el.className = 'gk-scene';
      el.dataset.scene = sc.id;
      el.style.cssText = 'position:absolute;inset:0;display:none;';
      stage.appendChild(el);
      const prevChapterScenes = scenes.slice(0, index).filter((s) => s.chapter && s.chapter === sc.chapter).length;
      const info = {
        scene: sc,
        index,
        el,
        dur: Math.max(0.001, Number(sc.durationSec) || 0.001),
        words: allWords.filter((w) => w.sceneId === sc.id),
        chapterIndex: sc.chapter ? chapterTitles.length - 1 : -1,
        chapterScene: prevChapterScenes,
      };
      if (typeof def.mount === 'function') def.mount(el, info);
      return { def, el, info, shown: false };
    });

    function show(item, on, opacity) {
      if (item.shown !== on) {
        item.el.style.display = on ? 'block' : 'none';
        item.shown = on;
      }
      if (on) item.el.style.opacity = String(opacity);
    }

    function drive(t) {
      let active = 0;
      for (let i = 0; i < scenes.length; i++) if (t >= scenes[i].startSec) active = i;
      const startA = Number(scenes[active]?.startSec || 0);
      const inFade = xfade > 0 && active > 0 && t < startA + xfade;
      const fadeIn = inFade ? ease.inOutCubic((t - startA) / xfade) : 1;
      items.forEach((item, i) => {
        const isActive = i === active;
        const isOutgoing = inFade && i === active - 1;
        show(item, isActive || isOutgoing, isActive ? fadeIn : 1);
        if (!isActive && !isOutgoing) return;
        if (typeof item.def.frame !== 'function') return;
        const lt = clamp(t - Number(scenes[i].startSec || 0), 0, item.info.dur);
        item.def.frame(lt, { ...item.info, t, p: lt / item.info.dur, isOutgoing });
      });
      // Keep the incoming scene on top while it fades in over the outgoing one.
      if (items[active]) items[active].el.style.zIndex = '2';
      if (inFade && items[active - 1]) items[active - 1].el.style.zIndex = '1';
    }

    init({
      ...config,
      duration: config.duration ?? timings.totalDurationSec,
      words: allWords,
      onFrame(t, meta) {
        drive(t);
        if (typeof config.onFrame === 'function') config.onFrame(t, meta);
      },
    });
    return { chapters: chapterTitles };
  }

  function mountPreviewControls({ duration, seek, audioSrc }) {
    const bar = document.createElement('div');
    bar.id = 'gerak-preview-hud';
    bar.style.cssText =
      'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9999;display:flex;align-items:center;gap:12px;padding:8px 14px;border-radius:999px;background:rgba(10,14,26,0.82);backdrop-filter:blur(10px);color:#F8FAFC;font:600 13px/1 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,0.45);border:1px solid rgba(255,255,255,0.14);';
    bar.innerHTML =
      '<button id="gk-play" style="all:unset;cursor:pointer;padding:6px 12px;border-radius:999px;background:#FCD966;color:#0F172A;font-weight:800;">▶ Play</button>' +
      `<input id="gk-scrub" type="range" min="0" max="${duration.toFixed(3)}" step="0.033" value="0" style="width:220px;accent-color:#FCD966;cursor:pointer;" />` +
      `<span id="gk-time" style="font-variant-numeric:tabular-nums;min-width:78px;text-align:right;">0.0 / ${duration.toFixed(1)}s</span>`;
    document.body.appendChild(bar);

    const playBtn = bar.querySelector('#gk-play');
    const scrub = bar.querySelector('#gk-scrub');
    const timeEl = bar.querySelector('#gk-time');
    const audio = audioSrc ? new Audio(audioSrc) : null;
    let playing = false;
    let curT = 0;
    let startWall = 0;
    let raf = 0;

    function updateHud(t) {
      scrub.value = String(t);
      timeEl.textContent = `${t.toFixed(1)} / ${duration.toFixed(1)}s`;
    }

    function tick(now) {
      if (!playing) return;
      curT = audio && !audio.paused && Number.isFinite(audio.currentTime) ? audio.currentTime : (now - startWall) / 1000;
      if (curT >= duration) {
        curT = duration;
        playing = false;
        playBtn.textContent = '▶ Replay';
        if (audio) audio.pause();
        seek(curT);
        updateHud(curT);
        return;
      }
      seek(curT);
      updateHud(curT);
      raf = requestAnimationFrame(tick);
    }

    playBtn.addEventListener('click', () => {
      if (playing) {
        playing = false;
        cancelAnimationFrame(raf);
        if (audio) audio.pause();
        playBtn.textContent = '▶ Play';
      } else {
        if (curT >= duration - 0.05) curT = 0;
        playing = true;
        startWall = performance.now() - curT * 1000;
        if (audio) {
          audio.currentTime = curT;
          audio.play().catch(() => {});
        }
        playBtn.textContent = '⏸ Pause';
        raf = requestAnimationFrame(tick);
      }
    });

    scrub.addEventListener('input', () => {
      curT = Number(scrub.value);
      if (audio) audio.currentTime = curT;
      if (playing) startWall = performance.now() - curT * 1000;
      seek(curT);
      updateHud(curT);
    });
  }

  /**
   * Deterministic 1D value noise in [-1, 1]. Same (x, seed) always gives the same value, so flame
   * flicker, camera shake and smoke wobble stay frame-exact between preview and MP4 export.
   */
  function hash1(i, seed) {
    let h = Math.imul((i | 0) ^ Math.imul(seed | 0, 0x9e3779b1), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return ((h >>> 0) / 4294967296) * 2 - 1;
  }
  function noise(x, seed = 1) {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return lerp(hash1(i, seed), hash1(i + 1, seed), u);
  }
  function fbm(x, seed = 1, octaves = 3) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += noise(x * freq, seed + o * 31) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return sum / norm;
  }

  /** Physically plausible motion curves (all pure functions of t). */
  const motion = {
    /** Distance travelled under constant acceleration from rest (rocket lift-off, falling object). */
    accel(t, t0, a, v0 = 0) {
      const d = Math.max(0, t - t0);
      return v0 * d + 0.5 * a * d * d;
    },
    /** Damped oscillation that starts at t0 (impact wobble, hold-down release, overshoot settle). */
    settle(t, t0, amp = 1, freq = 9, damp = 5) {
      if (t < t0) return 0;
      const d = t - t0;
      return amp * Math.exp(-damp * d) * Math.sin(freq * d);
    },
    /** Wheel / gear angle (radians) for a given travelled distance and radius: no sliding wheels. */
    roll(distance, radius) {
      return radius > 0 ? distance / radius : 0;
    },
  };

  /** Vertical speed streaks: the camera is climbing fast (streaks move down the frame). */
  function speedLines(ctx, { t, speed = 1400, count = 26, seed = 5, width = 1080, height = 1920, color = 'rgba(226,240,255,0.5)', lineWidth = 2, intensity = 1 } = {}) {
    if (intensity <= 0.01) return;
    const rng = makeRng(seed);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const x = rng() * width;
      const phase = rng();
      const len = (60 + rng() * 160) * clamp(speed / 1400, 0.2, 2.2);
      const span = height + len;
      const y = ((phase * span + t * speed * (0.7 + rng() * 0.6)) % span) - len;
      ctx.globalAlpha = intensity * (0.25 + rng() * 0.55);
      ctx.lineWidth = lineWidth * (0.6 + rng() * 0.8);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Twinkling starfield that scrolls with the camera (pass camera travel as offsetY for parallax). */
  function starfield(ctx, { t, seed = 2026, count = 140, width = 1080, height = 1920, offsetY = 0, intensity = 1 } = {}) {
    const rng = makeRng(seed);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const x = rng() * width;
      const depth = 0.25 + rng() * 0.75; // near stars move more than far stars
      const y0 = rng() * height;
      const r = 0.7 + rng() * 1.9 * depth;
      const ph = rng() * Math.PI * 2;
      const sp = 1.2 + rng() * 2.6;
      const y = (((y0 + offsetY * depth) % height) + height) % height;
      const tw = 0.55 + 0.45 * Math.sin(t * sp + ph);
      ctx.globalAlpha = intensity * (0.25 + 0.7 * depth) * tw;
      ctx.fillStyle = depth > 0.8 ? '#FFF7E6' : '#DCE7F5';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * GerakStudio.iso — true 30° isometric 3D engine.
   *
   * World axes: x right-down, y left-down, z up. The viewer sits at +x +y +z, so a face is visible
   * when its normal points toward (1,1,1), and "closer to camera" means a larger x + y + z.
   *
   * Two layers:
   *   - Legacy flat helpers (project, drawGrid, drawBox, drawCylinder, drawFlow, sortPainter).
   *   - Realism engine: camera rig, light rig, PBR-lite materials, iso.mesh() (lathe, box, tube,
   *     fin, plate, truss, arrow) with back-face culling + depth sorting + cast shadows, and
   *     volumetric effects (plume, smoke, glow, contact shadow).
   */
  const ISO_COS = Math.cos(Math.PI / 6); // 0.8660254
  const ISO_SIN = 0.5;
  const VIEW = [0.57735, 0.57735, 0.57735];

  const v3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
    lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
  };

  /* ---------- Colour (linear-light maths, sRGB output) ---------- */
  function parseColor(c) {
    if (Array.isArray(c)) return c;
    const s = String(c).trim();
    if (s[0] === '#') {
      let h = s.slice(1);
      if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
      const n = parseInt(h.slice(0, 6), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (m) {
      const p = m[1].split(',').map((x) => parseFloat(x));
      return [p[0], p[1], p[2]];
    }
    return [255, 255, 255];
  }
  const toLin = (v) => Math.pow(clamp(v / 255), 2.2);
  const toSrgb = (v) => Math.round(255 * Math.pow(clamp(v), 1 / 2.2));
  const linOf = (c) => parseColor(c).map(toLin);
  const cssOf = (lin, a = 1) =>
    a >= 0.999 ? `rgb(${toSrgb(lin[0])},${toSrgb(lin[1])},${toSrgb(lin[2])})` : `rgba(${toSrgb(lin[0])},${toSrgb(lin[1])},${toSrgb(lin[2])},${clamp(a).toFixed(3)})`;
  /** Lighten (f > 1) or darken (f < 1) any CSS colour; handy for UI accents that match the light rig. */
  function shade(color, f) {
    const lin = linOf(color);
    return cssOf(f <= 1 ? lin.map((v) => v * f) : lin.map((v) => lerp(v, 1, clamp(f - 1))));
  }

  /* ---------- Light rig (one per video, so every object shares the same sun) ---------- */
  const LIGHT = {
    dir: v3.norm([0.3, 0.62, 0.95]), // key light from upper-left-front → shadows fall back-right
    color: [1.0, 0.96, 0.9],
    intensity: 1.05,
    sky: [0.2, 0.24, 0.33], // hemisphere ambient from above
    ground: [0.06, 0.06, 0.07], // bounce from below
    rim: [0.42, 0.7, 1.0], // cool edge light (fresnel)
    rimStrength: 0.32,
  };
  function setLight(opts = {}) {
    if (opts.dir) LIGHT.dir = v3.norm(opts.dir);
    if (opts.color) LIGHT.color = linOf(opts.color);
    if (opts.intensity != null) LIGHT.intensity = opts.intensity;
    if (opts.sky) LIGHT.sky = linOf(opts.sky);
    if (opts.ground) LIGHT.ground = linOf(opts.ground);
    if (opts.rim) LIGHT.rim = linOf(opts.rim);
    if (opts.rimStrength != null) LIGHT.rimStrength = opts.rimStrength;
    return LIGHT;
  }

  /**
   * Material presets modelled on real surfaces. Override any field: iso.mat('paintWhite', { color: '#F1F5F9' }).
   * metal 0..1, rough 0..1, emissive = self-lit colour (hot nozzle, screens, LEDs), alpha for glass,
   * xray: true renders a ghosted cutaway shell (edges bright, faces see-through).
   */
  const MATERIALS = {
    paintWhite: { color: '#E8EDF2', metal: 0, rough: 0.45 },
    paintBlack: { color: '#1C2027', metal: 0, rough: 0.4 },
    paintRed: { color: '#C8382E', metal: 0, rough: 0.42 },
    paintOrange: { color: '#E2701F', metal: 0, rough: 0.5 },
    foamOrange: { color: '#C9692B', metal: 0, rough: 0.85 },
    carbon: { color: '#23272E', metal: 0.2, rough: 0.3 },
    steel: { color: '#A3ADB8', metal: 0.85, rough: 0.32 },
    darkSteel: { color: '#5B636D', metal: 0.8, rough: 0.38 },
    aluminium: { color: '#C9D1D9', metal: 0.75, rough: 0.28 },
    engineBell: { color: '#4A4F57', metal: 0.85, rough: 0.42 },
    copper: { color: '#B87333', metal: 0.9, rough: 0.33 },
    gold: { color: '#D8A43A', metal: 1, rough: 0.22 },
    concrete: { color: '#7D838B', metal: 0, rough: 0.92 },
    asphalt: { color: '#3A3F46', metal: 0, rough: 0.95 },
    rubber: { color: '#1F2328', metal: 0, rough: 0.8 },
    glass: { color: '#8FD6FF', metal: 0, rough: 0.05, alpha: 0.45 },
    solarCell: { color: '#1D3E7A', metal: 0.4, rough: 0.18 },
    plasticLight: { color: '#D9DEE5', metal: 0, rough: 0.55 },
    lox: { color: '#9EE8FF', metal: 0, rough: 0.2, emissive: '#1A6E8C', emissiveStrength: 0.35 },
    rp1: { color: '#F2B544', metal: 0, rough: 0.3, emissive: '#7A4300', emissiveStrength: 0.35 },
    hot: { color: '#FF9A3C', metal: 0, rough: 0.5, emissive: '#FF7A1A', emissiveStrength: 1 },
    xray: { color: '#9BE7FF', xray: true, alpha: 0.08 },
  };
  function mat(name, overrides) {
    const base = typeof name === 'string' ? MATERIALS[name] || { color: name } : name || {};
    return overrides ? Object.assign({}, base, overrides) : base;
  }
  function prepMat(m) {
    if (!m) m = MATERIALS.paintWhite;
    if (typeof m === 'string') m = MATERIALS[m] || { color: m };
    if (!m._lin) {
      Object.defineProperty(m, '_lin', { value: linOf(m.color || '#FFFFFF'), enumerable: false });
      Object.defineProperty(m, '_em', { value: m.emissive ? linOf(m.emissive) : null, enumerable: false });
    }
    return m;
  }

  /** Shade one face normal with the light rig: hemisphere ambient + Lambert + Blinn spec + fresnel rim. */
  function shadeNormal(n, m, extra) {
    m = prepMat(m);
    const base = m._lin;
    const metal = m.metal ?? 0;
    const rough = m.rough ?? 0.5;
    const L = LIGHT.dir;
    const ndl = Math.max(0, v3.dot(n, L));
    const hemi = (n[2] + 1) / 2;
    const ndv = clamp(v3.dot(n, VIEW));
    const H = v3.norm(v3.add(L, VIEW));
    const spec = ndl > 0 ? Math.pow(Math.max(0, v3.dot(n, H)), lerp(110, 5, rough)) * lerp(1.1, 0.06, rough) : 0;
    const fres = Math.pow(1 - ndv, 3);
    const kd = 1 - metal * 0.75;
    const out = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const amb = lerp(LIGHT.ground[c], LIGHT.sky[c], hemi);
      const env = metal * lerp(LIGHT.ground[c] * 1.4, LIGHT.sky[c] * 2.6, hemi); // fake reflection for metals
      const specTint = lerp(1, base[c], metal);
      let v = base[c] * (amb + env + kd * ndl * LIGHT.color[c] * LIGHT.intensity);
      v += specTint * spec * LIGHT.color[c] * LIGHT.intensity;
      v += LIGHT.rim[c] * fres * LIGHT.rimStrength * (m.rim ?? 1);
      if (m._em) v += m._em[c] * (m.emissiveStrength ?? 1);
      if (extra) v += extra[c];
      out[c] = v;
    }
    return out;
  }

  /* ---------- Camera rig ---------- */
  /**
   * iso.camera({ cx, cy, target:[x,y,z], zoom, shake, t, seed })
   * Returns { project(x,y,z) → {x,y}, zoom }. `target` is the world point that lands on (cx, cy).
   * `shake` (px) adds deterministic handheld/engine shake; keep it 0 except for ignition or impacts.
   */
  function camera({ cx = 540, cy = 960, target = [0, 0, 0], zoom = 1, shake = 0, t = 0, seed = 11, drift = 0 } = {}) {
    let sx = 0;
    let sy = 0;
    if (shake > 0) {
      sx += fbm(t * 22, seed, 2) * shake;
      sy += fbm(t * 22, seed + 5, 2) * shake;
    }
    if (drift > 0) {
      sx += noise(t * 0.35, seed + 9) * drift;
      sy += noise(t * 0.3, seed + 13) * drift;
    }
    const [tx, ty, tz] = target;
    const project = (x, y, z = 0) => ({
      x: cx + sx + (x - tx - (y - ty)) * ISO_COS * zoom,
      y: cy + sy + (x - tx + (y - ty)) * ISO_SIN * zoom - (z - tz) * zoom,
    });
    return { cx, cy, target, zoom, project, scale: zoom };
  }

  /**
   * Keyframed camera move. keys = [{ t, target:[x,y,z], zoom, ease:'inOutCubic' }, ...] (sorted by t).
   * The ease of a key shapes the move that ARRIVES at that key. Extra options pass to iso.camera.
   */
  function cameraPath(t, keys, extra = {}) {
    let target = keys[0].target;
    let zoom = keys[0].zoom ?? 1;
    for (let i = 1; i < keys.length; i++) {
      const a = keys[i - 1];
      const b = keys[i];
      if (t <= a.t) break;
      const fn = typeof b.ease === 'function' ? b.ease : ease[b.ease || 'inOutCubic'];
      const p = fn(invLerp(a.t, b.t, t));
      target = v3.lerp(a.target, b.target, p);
      zoom = lerp(a.zoom ?? 1, b.zoom ?? 1, p);
    }
    return camera(Object.assign({ target, zoom, t }, extra));
  }

  /** Legacy option bags ({ox, oy, scale}) and the new { cam } both resolve to one projector. */
  function projectorOf(opts) {
    if (opts && opts.cam) return opts.cam.project;
    const ox = opts?.ox ?? 540;
    const oy = opts?.oy ?? 960;
    const scale = opts?.scale ?? 1;
    return (x, y, z = 0) => iso.project(x, y, z, ox, oy, scale);
  }
  const zoomOf = (opts) => (opts && opts.cam ? opts.cam.zoom : opts?.scale ?? 1);

  /* ---------- Transform (position, tilt, spin) ---------- */
  /**
   * iso.xform({ x, y, z, tilt, tiltDir, spin, pivot, s }) → (lx, ly, lz) → [wx, wy, wz]
   * spin: rotation about the object's own vertical axis (turntable). tilt: lean angle (rad) toward
   * azimuth tiltDir (rad, 0 = +x). pivot: local height the tilt hinges on. s: uniform scale.
   */
  function xform({ x = 0, y = 0, z = 0, tilt = 0, tiltDir = 0, spin = 0, pivot = 0, s = 1 } = {}) {
    const pivZ = Array.isArray(pivot) ? Number(pivot[2] || 0) : Number(pivot) || 0;
    const cs = Math.cos(spin);
    const ss = Math.sin(spin);
    const kx = -Math.sin(tiltDir);
    const ky = Math.cos(tiltDir);
    const ca = Math.cos(tilt);
    const sa = Math.sin(tilt);
    const oc = 1 - ca;
    // Rodrigues rotation about horizontal axis k = (kx, ky, 0)
    const R = [
      [ca + kx * kx * oc, kx * ky * oc, ky * sa],
      [ky * kx * oc, ca + ky * ky * oc, -kx * sa],
      [-ky * sa, kx * sa, ca],
    ];
    const fn = (lx, ly, lz) => {
      const px = lx * cs - ly * ss;
      const py = lx * ss + ly * cs;
      const pz = lz - pivZ;
      return [
        x + s * (R[0][0] * px + R[0][1] * py + R[0][2] * pz),
        y + s * (R[1][0] * px + R[1][1] * py + R[1][2] * pz),
        z + s * (R[2][0] * px + R[2][1] * py + R[2][2] * pz + pivZ),
      ];
    };
    fn.axis = [R[0][2], R[1][2], R[2][2]];
    fn.s = s;
    return fn;
  }
  const IDENTITY = xform();

  /* ---------- Profile generators for lathe (surfaces of revolution) ---------- */
  /** All profiles are arrays of [z, r] from bottom to top. Concatenate with iso.profile.join(...). */
  const profile = {
    cylinder: (r, h, z0 = 0) => [[z0, r], [z0 + h, r]],
    cone: (r0, r1, h, z0 = 0) => [[z0, r0], [z0 + h, r1]],
    /** Tangent ogive nose: the classic rocket fairing / bullet shape. */
    ogive(r, h, z0 = 0, n = 10) {
      const rho = (r * r + h * h) / (2 * r);
      const out = [];
      for (let i = 0; i <= n; i++) {
        const zz = (h * i) / n;
        const rr = Math.sqrt(Math.max(0, rho * rho - zz * zz)) + r - rho;
        out.push([z0 + zz, Math.max(0, rr)]);
      }
      return out;
    },
    /** Elliptical dome (tank bulkhead, capsule top). up=false gives a bottom dome. */
    dome(r, h, z0 = 0, n = 8, up = true) {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * (Math.PI / 2);
        if (up) out.push([z0 + Math.sin(a) * h, Math.cos(a) * r]);
        else out.unshift([z0 - Math.sin(a) * h, Math.cos(a) * r]);
      }
      return out;
    },
    /** Bell nozzle: exit (wide, bottom) up to throat (narrow, top) with a real parabolic contour. */
    bell(rThroat, rExit, h, z0 = 0, n = 10) {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        out.push([z0 + s * h, rThroat + (rExit - rThroat) * Math.pow(1 - s, 0.55)]);
      }
      return out;
    },
    join(...parts) {
      const out = [];
      for (const p of parts) for (const pt of p) {
        const last = out[out.length - 1];
        if (last && Math.abs(last[0] - pt[0]) < 1e-6 && Math.abs(last[1] - pt[1]) < 1e-6) continue;
        out.push(pt);
      }
      return out;
    },
  };

  function newellNormal(pts) {
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return [nx, ny, nz];
  }

  let shadowCanvas = null;

  /**
   * iso.mesh() — collect faces from many parts, then draw them in one depth-sorted pass so fins,
   * engines, legs and bodies occlude each other correctly.
   */
  function mesh() {
    const faces = [];
    const api = {
      faces,
      /** Any planar polygon in world space. opts: { doubleSided, bias, matFront, alpha } */
      poly(pts, material, opts = {}) {
        faces.push({ pts, mat: prepMat(material), ds: !!opts.doubleSided, bias: opts.bias || 0 });
        return api;
      },
      /** World-space line (truss members, cables, antennas). width in world units. */
      line(a, b, material, width = 2, normal = [0, 0, 1]) {
        faces.push({ line: true, pts: [a, b], mat: prepMat(material), width, n: v3.norm(normal), bias: 0 });
        return api;
      },
      /**
       * Surface of revolution around the local z axis.
       * profile: [[z, r], ...] bottom→top (an optional 3rd item sets that segment's material).
       * opts: { xf, mat, segs, phase, paint(phi, zMid, ring, seg) → material, capTop, capBottom,
       * capMat, doubleSided, sweep:[a0, a1] }
       */
      lathe(prof, opts = {}) {
        const xf = opts.xf || IDENTITY;
        const segs = opts.segs || 48;
        const phase = opts.phase || 0;
        // sweep: [a0, a1] builds only part of the revolution, e.g. a cutaway with the front wedge
        // removed. Pair it with doubleSided: true so the inner wall shows.
        const sweep = opts.sweep;
        const nPts = sweep ? segs + 1 : segs;
        const angle = (k) => (sweep ? sweep[0] + (k / segs) * (sweep[1] - sweep[0]) : phase + (k / segs) * Math.PI * 2);
        const baseMat = prepMat(opts.mat);
        const rings = prof.map(([z, r]) => {
          const ring = [];
          for (let k = 0; k < nPts; k++) {
            const a = angle(k);
            ring.push(xf(Math.cos(a) * r, Math.sin(a) * r, z));
          }
          return ring;
        });
        for (let i = 0; i < prof.length - 1; i++) {
          const segMat = prof[i][2] ? prepMat(prof[i][2]) : baseMat;
          const zMid = (prof[i][0] + prof[i + 1][0]) / 2;
          for (let k = 0; k < segs; k++) {
            const k2 = sweep ? k + 1 : (k + 1) % segs;
            let m = segMat;
            if (opts.paint) {
              const p = opts.paint((angle(k) + angle(k + 1)) / 2, zMid, i, k);
              if (p) m = prepMat(p);
            }
            faces.push({ pts: [rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k]], mat: m, ds: !!opts.doubleSided, bias: opts.bias || 0 });
          }
        }
        if (sweep) return api;
        const last = prof[prof.length - 1];
        if (opts.capTop !== false && last[1] > 0.01) faces.push({ pts: rings[rings.length - 1], mat: opts.capMat ? prepMat(opts.capMat) : last[2] ? prepMat(last[2]) : baseMat, ds: false, bias: opts.bias || 0 });
        if (opts.capBottom && prof[0][1] > 0.01) faces.push({ pts: [...rings[0]].reverse(), mat: opts.capMat ? prepMat(opts.capMat) : baseMat, ds: false, bias: opts.bias || 0 });
        return api;
      },
      /** Axis-aligned (in local space) box; pass center: true to center (x, y) on origin, and xf to rotate/tilt it with its parent. */
      box({ x = 0, y = 0, z = 0, w = 10, d = 10, h = 10, mat: m, xf = IDENTITY, top, bias = 0, center = false } = {}) {
        const bx = center ? x - w / 2 : x;
        const by = center ? y - d / 2 : y;
        const P = (a, b, c) => xf(bx + a, by + b, z + c);
        const c = [P(0, 0, 0), P(w, 0, 0), P(w, d, 0), P(0, d, 0), P(0, 0, h), P(w, 0, h), P(w, d, h), P(0, d, h)];
        const M = prepMat(m);
        const T = top ? prepMat(top) : M;
        faces.push({ pts: [c[4], c[5], c[6], c[7]], mat: T, bias });
        faces.push({ pts: [c[3], c[2], c[1], c[0]], mat: M, bias });
        faces.push({ pts: [c[0], c[1], c[5], c[4]], mat: M, bias });
        faces.push({ pts: [c[1], c[2], c[6], c[5]], mat: M, bias });
        faces.push({ pts: [c[2], c[3], c[7], c[6]], mat: M, bias });
        faces.push({ pts: [c[3], c[0], c[4], c[7]], mat: M, bias });
        return api;
      },
      /** Round pipe / strut between two world points. */
      tube(from, to, r, m, opts = {}) {
        const a = v3.sub(to, from);
        const L = v3.len(a);
        if (L < 1e-6) return api;
        const ax = v3.mul(a, 1 / L);
        const ref = Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
        const u = v3.norm(v3.cross(ax, ref));
        const v = v3.cross(ax, u);
        const frame = (lx, ly, lz) => v3.add(from, v3.add(v3.add(v3.mul(u, lx), v3.mul(v, ly)), v3.mul(ax, lz)));
        return api.lathe(opts.profile || [[0, r], [L, r]], { xf: frame, mat: m, segs: opts.segs || 14, capTop: opts.caps !== false, capBottom: opts.caps !== false });
      },
      /** Solid 3D arrow (force vectors, flow direction): shaft + cone head. */
      arrow(from, to, { r = 6, head = 3.2, headLen = 0.3, mat: m = MATERIALS.paintWhite, segs = 20 } = {}) {
        const a = v3.sub(to, from);
        const L = v3.len(a);
        if (L < 1e-6) return api;
        const hl = Math.min(L * 0.6, Math.max(L * headLen, r * 4));
        const prof = [[0, r], [L - hl, r], [L - hl, r * head], [L, 0]];
        return api.tube(from, to, r, m, { profile: prof, segs, caps: true });
      },
      /** Thin flat plate in local space (fins, wings, solar panels, signs). pts = [[lx,ly,lz], ...]. */
      plate(localPts, m, { xf = IDENTITY, bias = 0 } = {}) {
        faces.push({ pts: localPts.map((p) => xf(p[0], p[1], p[2])), mat: prepMat(m), ds: true, bias });
        return api;
      },
      /**
       * Trapezoid fins around a body of radius r. z0 = root trailing edge height.
       * count fins starting at azimuth `phase`. sweep = how far the tip's trailing edge drops below z0.
       */
      fins({ xf = IDENTITY, r, z0 = 0, count = 4, phase = Math.PI / 4, rootChord = 40, tipChord = 20, span = 30, sweep = 0, mat: m = MATERIALS.paintBlack }) {
        for (let i = 0; i < count; i++) {
          const a = phase + (i / count) * Math.PI * 2;
          const dx = Math.cos(a);
          const dy = Math.sin(a);
          const R0 = r * 0.98;
          const R1 = r + span;
          api.plate(
            [
              [dx * R0, dy * R0, z0],
              [dx * R1, dy * R1, z0 - sweep],
              [dx * R1, dy * R1, z0 - sweep + tipChord],
              [dx * R0, dy * R0, z0 + rootChord],
            ],
            m,
            { xf },
          );
        }
        return api;
      },
      /** Open lattice tower (launch gantry, crane, pylon, bridge): legs, rings and X-bracing. */
      truss({ x = 0, y = 0, z = 0, w = 40, d = 40, h = 300, bays = 10, mat: m = MATERIALS.paintRed, beam = 2.6, xf = IDENTITY } = {}) {
        const C = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
        const sideN = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]];
        const at = (ci, zz) => xf(C[ci][0], C[ci][1], z + zz);
        for (let ci = 0; ci < 4; ci++) api.line(at(ci, 0), at(ci, h), m, beam * 1.5, sideN[ci]);
        for (let b = 0; b <= bays; b++) {
          const zz = (h * b) / bays;
          for (let ci = 0; ci < 4; ci++) api.line(at(ci, zz), at((ci + 1) % 4, zz), m, beam, sideN[ci]);
        }
        for (let b = 0; b < bays; b++) {
          const z1 = (h * b) / bays;
          const z2 = (h * (b + 1)) / bays;
          for (let ci = 0; ci < 4; ci++) {
            const cj = (ci + 1) % 4;
            api.line(at(ci, z1), at(cj, z2), m, beam * 0.7, sideN[ci]);
            api.line(at(cj, z1), at(ci, z2), m, beam * 0.7, sideN[ci]);
          }
        }
        return api;
      },
      merge(other) {
        for (const f of other.faces) faces.push(f);
        return api;
      },
      /**
       * Depth-sorted, back-face-culled, lit draw.
       * opts: { alpha, outline (css colour), innerLight: { color, strength } for glowing cavities,
       *   snap (px: snap projected vertices to a coarse grid, the 90s console "vertex wobble"),
       *   fog: { color, from, to } (depth = x+y+z; faces fade toward `color` as depth goes from→to),
       *   bands (posterise light into N steps for a cel / toy look) }.
       */
      draw(ctx, cam, opts = {}) {
        const list = [];
        for (const f of faces) {
          let depth = 0;
          for (const p of f.pts) depth += p[0] + p[1] + p[2];
          depth = depth / f.pts.length + f.bias;
          if (f.line) {
            list.push({ f, depth, n: f.n });
            continue;
          }
          let n = newellNormal(f.pts);
          const l = v3.len(n);
          if (l < 1e-9) continue;
          n = v3.mul(n, 1 / l);
          const facing = v3.dot(n, VIEW);
          let inner = false;
          if (facing <= 0) {
            if (!f.ds && !f.mat.xray) continue;
            n = v3.mul(n, -1);
            inner = true;
          }
          list.push({ f, depth, n, inner });
        }
        list.sort((a, b) => a.depth - b.depth);
        const snap = opts.snap > 0 ? opts.snap : 0;
        const P = snap
          ? (x, y, zz) => {
              const s = cam.project(x, y, zz);
              return { x: Math.round(s.x / snap) * snap, y: Math.round(s.y / snap) * snap };
            }
          : cam.project;
        const z = cam.zoom;
        const fog = opts.fog ? { lin: linOf(opts.fog.color || '#9FB4C8'), from: opts.fog.from ?? 0, to: opts.fog.to ?? -600, max: opts.fog.max ?? 1 } : null;
        const bands = opts.bands > 1 ? opts.bands : 0;
        const finish = (col, depth) => {
          if (bands) {
            const lum = 0.2126 * col[0] + 0.7152 * col[1] + 0.0722 * col[2];
            if (lum > 1e-4) {
              const q = Math.ceil(Math.pow(lum, 1 / 2.2) * bands) / bands;
              const k = Math.pow(q, 2.2) / lum;
              col = col.map((v) => v * k);
            }
          }
          if (fog) {
            const f = invLerp(fog.from, fog.to, depth) * fog.max;
            if (f > 0) col = col.map((v, c) => lerp(v, fog.lin[c], f));
          }
          return col;
        };
        ctx.save();
        const ga = opts.alpha ?? 1;
        const innerLight = opts.innerLight && opts.innerLight.strength > 0 ? linOf(opts.innerLight.color).map((v) => v * opts.innerLight.strength) : null;
        for (const it of list) {
          const f = it.f;
          const m = f.mat;
          if (f.line) {
            const a = P(f.pts[0][0], f.pts[0][1], f.pts[0][2]);
            const b = P(f.pts[1][0], f.pts[1][1], f.pts[1][2]);
            ctx.globalAlpha = ga * (m.alpha ?? 1);
            ctx.strokeStyle = cssOf(finish(shadeNormal(it.n, m), it.depth));
            ctx.lineWidth = Math.max(0.8, f.width * z);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            continue;
          }
          let alpha = m.alpha ?? 1;
          let col;
          if (m.xray) {
            const edge = Math.pow(1 - Math.abs(v3.dot(it.n, VIEW)), 2.2);
            alpha = clamp((m.alpha ?? 0.08) + edge * 0.75);
            col = m._lin.map((v) => v * (0.6 + edge));
          } else {
            col = shadeNormal(it.n, m);
            if (it.inner) {
              // Inside of a cavity (cutaway nozzle, open cup): occluded, so darker, optionally lit
              // by what glows inside it (opts.innerLight = { color, strength }).
              const occ = m.inner ?? 0.45;
              col = col.map((v, c) => v * occ + (innerLight ? innerLight[c] : 0));
            }
          }
          ctx.globalAlpha = ga * alpha;
          const css = cssOf(finish(col, it.depth));
          ctx.fillStyle = css;
          ctx.beginPath();
          for (let i = 0; i < f.pts.length; i++) {
            const s = P(f.pts[i][0], f.pts[i][1], f.pts[i][2]);
            if (i === 0) ctx.moveTo(s.x, s.y);
            else ctx.lineTo(s.x, s.y);
          }
          ctx.closePath();
          ctx.fill();
          if (alpha >= 0.999) {
            // Seal hairline seams between neighbouring facets.
            ctx.strokeStyle = css;
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
          if (opts.outline) {
            ctx.strokeStyle = opts.outline;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
        ctx.restore();
        return api;
      },
      /**
       * Cast shadow of the whole mesh onto the ground plane z = ground, along the light direction.
       * Drawn as one soft, non-overlapping silhouette. Call BEFORE draw(), after the floor.
       */
      shadow(ctx, cam, { ground = 0, alpha = 0.38, blur = 5, color = '#02060F' } = {}) {
        const W = ctx.canvas.width;
        const H = ctx.canvas.height;
        if (!shadowCanvas) shadowCanvas = document.createElement('canvas');
        if (shadowCanvas.width !== W || shadowCanvas.height !== H) {
          shadowCanvas.width = W;
          shadowCanvas.height = H;
        }
        const sc = shadowCanvas.getContext('2d');
        sc.setTransform(1, 0, 0, 1, 0, 0);
        sc.clearRect(0, 0, W, H);
        sc.fillStyle = color;
        sc.strokeStyle = color;
        const L = LIGHT.dir;
        const P = cam.project;
        const flat = (p) => {
          const k = Math.max(0, p[2] - ground) / L[2];
          return P(p[0] - L[0] * k, p[1] - L[1] * k, ground);
        };
        for (const f of faces) {
          if (f.mat.xray || (f.mat.alpha ?? 1) < 0.3) continue;
          if (f.line) {
            const a = flat(f.pts[0]);
            const b = flat(f.pts[1]);
            sc.lineWidth = Math.max(1, f.width * cam.zoom);
            sc.beginPath();
            sc.moveTo(a.x, a.y);
            sc.lineTo(b.x, b.y);
            sc.stroke();
            continue;
          }
          sc.beginPath();
          f.pts.forEach((p, i) => {
            const s = flat(p);
            if (i === 0) sc.moveTo(s.x, s.y);
            else sc.lineTo(s.x, s.y);
          });
          sc.closePath();
          sc.fill();
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        if (blur > 0) ctx.filter = `blur(${blur}px)`;
        ctx.drawImage(shadowCanvas, 0, 0);
        ctx.restore();
        return api;
      },
    };
    return api;
  }

  /* ---------- Volumetric effects (screen-space, anchored to world points) ---------- */

  /** Soft additive light pool on the ground (engine glow on the pad, lamp light, lava, screens). */
  function drawGlow(ctx, { cam, at = [0, 0, 0], r = 120, color = '#FF9A3C', intensity = 1, ground = true } = {}) {
    if (intensity <= 0.01) return;
    const c = cam.project(at[0], at[1], at[2]);
    const R = r * 1.2247 * cam.zoom;
    const col = parseColor(color);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(c.x, c.y);
    if (ground) ctx.scale(1, 0.5774);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${(0.55 * intensity).toFixed(3)})`);
    g.addColorStop(0.35, `rgba(${col[0]},${col[1]},${col[2]},${(0.22 * intensity).toFixed(3)})`);
    g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Ambient-occlusion contact shadow under an object; it shrinks and fades as the object lifts. */
  function drawContactShadow(ctx, { cam, at = [0, 0, 0], r = 60, lift = 0, alpha = 0.5 } = {}) {
    const c = cam.project(at[0], at[1], at[2]);
    const k = 1 + lift / (r * 3);
    const R = r * 1.2247 * cam.zoom * k;
    const a = alpha / (k * k);
    if (a < 0.01) return;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(1, 0.5774);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, `rgba(0,0,0,${a.toFixed(3)})`);
    g.addColorStop(0.6, `rgba(0,0,0,${(a * 0.45).toFixed(3)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const PLUME_KINDS = {
    // RP-1/LOX: bright orange-yellow, opaque, Mach diamonds at sea level.
    kerolox: { stops: [[0, '255,251,236', 1], [0.12, '255,226,150', 0.95], [0.45, '255,150,50', 0.7], [0.8, '220,80,20', 0.25], [1, '180,50,10', 0]], glow: '255,140,50', core: '255,255,245', diamonds: '255,248,220' },
    // LH2/LOX: almost transparent pale blue-violet (Space Shuttle main engines, upper stages).
    hydrolox: { stops: [[0, '235,244,255', 0.95], [0.18, '170,200,255', 0.55], [0.55, '130,150,255', 0.2], [1, '110,120,255', 0]], glow: '140,170,255', core: '255,255,255', diamonds: '235,240,255' },
    // Solid boosters: blinding white-yellow, long, dense.
    solid: { stops: [[0, '255,255,250', 1], [0.25, '255,240,190', 0.95], [0.6, '255,190,90', 0.6], [1, '255,140,40', 0]], glow: '255,200,120', core: '255,255,255', diamonds: '255,255,240' },
    // Methalox (Raptor): clear blue core, faint orange tail.
    methalox: { stops: [[0, '225,235,255', 0.95], [0.2, '150,175,255', 0.6], [0.55, '230,140,90', 0.25], [1, '200,90,60', 0]], glow: '150,170,255', core: '255,255,255', diamonds: '240,245,255' },
  };

  /**
   * Rocket / jet exhaust plume from a nozzle exit.
   * at: nozzle exit (world), dir: exhaust direction (world, default straight down), r: exit radius,
   * length: plume length (world), throttle 0..1, expansion 0 (sea level, tight + Mach diamonds)
   * → 1 (vacuum, huge soft bloom), kind: kerolox | hydrolox | solid | methalox.
   */
  function drawPlume(ctx, { cam, at = [0, 0, 0], dir = [0, 0, -1], r = 10, length = 160, t = 0, throttle = 1, expansion = 0, kind = 'kerolox', seed = 3, alpha = 1 } = {}) {
    if (throttle <= 0.01 || alpha <= 0.01) return;
    const K = PLUME_KINDS[kind] || PLUME_KINDS.kerolox;
    const o = cam.project(at[0], at[1], at[2]);
    const tipW = cam.project(at[0] + dir[0] * length, at[1] + dir[1] * length, at[2] + dir[2] * length);
    let ux = tipW.x - o.x;
    let uy = tipW.y - o.y;
    const Lfull = Math.hypot(ux, uy) || 1;
    ux /= Lfull;
    uy /= Lfull;
    const px = -uy;
    const py = ux;
    const flick = 1 + 0.07 * fbm(t * 9, seed, 3);
    const L = Lfull * clamp(throttle * 1.1, 0, 1) * flick * (1 + expansion * 0.35);
    const rw = r * 1.2247 * cam.zoom;
    const width = (s, k = 1, pointy = 0) => {
      // Wider shells start at the nozzle lip and flare out, so nothing pokes out sideways at the exit.
      if (k > 1) k = 1 + (k - 1) * ease.outCubic(Math.min(1, s / 0.3));
      const grow = 0.92 + (0.38 + 3.4 * expansion) * Math.pow(s, 0.75);
      const taper = Math.pow(Math.max(0, 1 - Math.pow(s, 2.4 - pointy * 1.3)), 0.55 + pointy * 0.5);
      const wob = 1 + 0.09 * fbm(s * 5 - t * 13, seed + 4, 2);
      return rw * grow * taper * wob * k * (0.65 + 0.35 * throttle);
    };
    const path = (k, lenK, pointy = 0) => {
      const N = 28;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const s = i / N;
        const w = width(s, k, pointy);
        const x = o.x + ux * s * L * lenK + px * w;
        const y = o.y + uy * s * L * lenK + py * w;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = N; i >= 0; i--) {
        const s = i / N;
        const w = width(s, k, pointy);
        ctx.lineTo(o.x + ux * s * L * lenK - px * w, o.y + uy * s * L * lenK - py * w);
      }
      ctx.closePath();
    };
    const along = (lenK) => ctx.createLinearGradient(o.x, o.y, o.x + ux * L * lenK, o.y + uy * L * lenK);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // 1. Soft atmospheric glow (blurred, so the edge dissolves instead of ending in a slab)
    ctx.filter = `blur(${Math.max(2, rw * 0.45).toFixed(1)}px)`;
    const gG = along(1.05);
    gG.addColorStop(0, `rgba(${K.glow},${(0.4 * alpha).toFixed(3)})`);
    gG.addColorStop(0.55, `rgba(${K.glow},${(0.2 * alpha).toFixed(3)})`);
    gG.addColorStop(1, `rgba(${K.glow},0)`);
    ctx.fillStyle = gG;
    path(1.9, 1.05, 1);
    ctx.fill();
    // 2. Flame body: a softened outer layer plus a sharper inner layer
    for (const [k, a, blur] of [[1.0, 0.6, 0.1], [0.62, 0.55, 0.03]]) {
      ctx.filter = `blur(${Math.max(0.5, rw * blur).toFixed(1)}px)`;
      const g = along(1);
      for (const [s, c, sa] of K.stops) g.addColorStop(s, `rgba(${c},${(sa * a * alpha).toFixed(3)})`);
      ctx.fillStyle = g;
      path(k, 1 - (1 - k) * 0.25, 0.4);
      ctx.fill();
    }
    ctx.filter = 'none';
    // 3. Hot core
    const gC = along(0.4);
    gC.addColorStop(0, `rgba(${K.core},${(0.95 * alpha).toFixed(3)})`);
    gC.addColorStop(1, `rgba(${K.core},0)`);
    ctx.fillStyle = gC;
    path(0.4, 0.4, 0.6);
    ctx.fill();
    // 4. Mach diamonds (shock cells) only exist while the plume is pressure-matched near sea level
    const dAlpha = clamp(1 - expansion * 2.2) * alpha * throttle;
    if (dAlpha > 0.02) {
      ctx.filter = `blur(${Math.max(0.5, rw * 0.02).toFixed(1)}px)`;
      for (let i = 0; i < 5; i++) {
        const s = 0.1 + i * 0.13;
        const w = width(s, 0.42) * (1 - i * 0.1);
        const len = w * 1.5;
        const cxp = o.x + ux * s * L;
        const cyp = o.y + uy * s * L;
        ctx.fillStyle = `rgba(${K.diamonds},${(dAlpha * (0.85 - i * 0.14)).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(cxp - ux * len, cyp - uy * len);
        ctx.lineTo(cxp + px * w, cyp + py * w);
        ctx.lineTo(cxp + ux * len, cyp + uy * len);
        ctx.lineTo(cxp - px * w, cyp - py * w);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /**
   * Billowing exhaust / steam clouds (launch pad deluge, factory chimney, explosions, dust).
   * Puffs are born at `rate`/s from `start` to `until`, travel along `dirs` (world xy unit vectors),
   * grow, rise and fade over `life` seconds. `glow` tints puffs near the source while burning.
   */
  function drawSmoke(ctx, { cam, at = [0, 0, 0], t, start = 0, until = Infinity, rate = 14, life = 3.2, spread = 260, rise = 70, size = [24, 110], dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]], seed = 7, color = '#E3E7EC', shadow = '#555D69', glow = null, glowStrength = 0, alpha = 0.92 } = {}) {
    if (t < start) return;
    const first = Math.max(0, Math.floor((t - life - start) * rate));
    const last = Math.floor((Math.min(t, until) - start) * rate);
    const puffs = [];
    for (let i = first; i <= last; i++) {
      const born = start + i / rate;
      const a = (t - born) / life;
      if (a < 0 || a > 1) continue;
      const h1 = (hash1(i, seed) + 1) / 2;
      const h2 = (hash1(i, seed + 1) + 1) / 2;
      const h3 = (hash1(i, seed + 2) + 1) / 2;
      const d = dirs[Math.floor(h1 * dirs.length) % dirs.length];
      const jitter = (h2 - 0.5) * 0.9;
      const dx = d[0] * Math.cos(jitter) - d[1] * Math.sin(jitter);
      const dy = d[0] * Math.sin(jitter) + d[1] * Math.cos(jitter);
      const dist = spread * ease.outCubic(a) * (0.55 + 0.45 * h3);
      const wx = at[0] + dx * dist;
      const wy = at[1] + dy * dist;
      const wz = at[2] + rise * Math.pow(a, 1.25) * (0.5 + h2);
      const rad = lerp(size[0], size[1], ease.outCubic(a)) * (0.7 + 0.6 * h3);
      const fade = Math.min(1, a / 0.07) * Math.pow(1 - a, 1.4);
      puffs.push({ wx, wy, wz, rad, fade, a, depth: wx + wy + wz });
    }
    puffs.sort((p, q) => p.depth - q.depth);
    const hi = parseColor(color);
    const lo = parseColor(shadow);
    const gl = glow ? parseColor(glow) : null;
    ctx.save();
    for (const p of puffs) {
      const s = cam.project(p.wx, p.wy, p.wz);
      const R = p.rad * cam.zoom;
      const warm = gl ? glowStrength * Math.pow(1 - p.a, 2.5) : 0;
      const mix = (c) => [0, 1, 2].map((k) => Math.round(lerp(c[k], gl ? gl[k] : c[k], warm)));
      const H = mix(hi);
      const D = mix(lo);
      const g = ctx.createRadialGradient(s.x - R * 0.28, s.y - R * 0.36, R * 0.08, s.x, s.y, R);
      g.addColorStop(0, `rgba(${H[0]},${H[1]},${H[2]},${(alpha * p.fade).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(${Math.round(lerp(H[0], D[0], 0.5))},${Math.round(lerp(H[1], D[1], 0.5))},${Math.round(lerp(H[2], D[2], 0.5))},${(alpha * p.fade * 0.9).toFixed(3)})`);
      g.addColorStop(0.85, `rgba(${D[0]},${D[1]},${D[2]},${(alpha * p.fade * 0.55).toFixed(3)})`);
      g.addColorStop(1, `rgba(${D[0]},${D[1]},${D[2]},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, R, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const iso = {
    /** Project 3D world coords (x right-down, y left-down, z up) to 2D canvas (sx, sy). */
    project(x, y, z, ox = 540, oy = 960, scale = 1) {
      return {
        x: ox + (x - y) * ISO_COS * scale,
        y: oy + (x + y) * ISO_SIN * scale - z * scale,
      };
    },

    /**
     * Isometric floor grid. `fade: true` dissolves the grid toward its edges (no hard diamond
     * border). Accepts { cam } or legacy { ox, oy } (legacy grid is centred on the origin).
     */
    drawGrid(ctx, { cols = 8, rows = 8, tile = 54, ox = 540, oy = 1120, cam, z = 0, color = 'rgba(92, 225, 230, 0.14)', lineWidth = 1.4, fade = false } = {}) {
      const P = cam ? (x, y) => cam.project(x, y, z) : (x, y) => iso.project(x, y, z, ox, oy);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      const halfC = (cols * tile) / 2;
      const halfR = (rows * tile) / 2;
      const maxR = Math.max(halfC, halfR);
      const seg = (x1, y1, x2, y2) => {
        if (!fade) {
          const a = P(x1, y1);
          const b = P(x2, y2);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          return;
        }
        const N = 12;
        for (let i = 0; i < N; i++) {
          const s0 = i / N;
          const s1 = (i + 1) / N;
          const mx = lerp(x1, x2, (s0 + s1) / 2);
          const my = lerp(y1, y2, (s0 + s1) / 2);
          ctx.globalAlpha = Math.pow(clamp(1 - Math.hypot(mx, my) / maxR), 1.3);
          const a = P(lerp(x1, x2, s0), lerp(y1, y2, s0));
          const b = P(lerp(x1, x2, s1), lerp(y1, y2, s1));
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      };
      for (let i = 0; i <= cols; i++) seg(-halfC + i * tile, -halfR, -halfC + i * tile, halfR);
      for (let j = 0; j <= rows; j++) seg(-halfC, -halfR + j * tile, halfC, -halfR + j * tile);
      ctx.restore();
    },

    /**
     * 3-face isometric box. Pass `color` (one base colour) to get faces lit by the shared light rig,
     * or the legacy top/left/right colours.
     */
    drawBox(ctx, opts) {
      const {
        x = 0,
        y = 0,
        z = 0,
        w = 80,
        d = 80,
        h = 80,
        stroke = 'rgba(255,255,255,0.22)',
        shadow = false,
      } = opts;
      let { top = '#E2E8F0', left = '#94A3B8', right = '#475569' } = opts;
      if (opts.color || opts.mat) {
        const m = prepMat(opts.mat || { color: opts.color, rough: 0.55 });
        top = cssOf(shadeNormal([0, 0, 1], m));
        left = cssOf(shadeNormal([0, 1, 0], m));
        right = cssOf(shadeNormal([1, 0, 0], m));
      }
      const P = projectorOf(opts);

      ctx.save();
      if (shadow && z >= 0) {
        const s0 = P(x + 8, y + 8, 0);
        const s1 = P(x + w + 8, y + 8, 0);
        const s2 = P(x + w + 8, y + d + 8, 0);
        const s3 = P(x + 8, y + d + 8, 0);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.36)';
        ctx.beginPath();
        ctx.moveTo(s0.x, s0.y);
        ctx.lineTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.lineTo(s3.x, s3.y);
        ctx.closePath();
        ctx.fill();
      }

      const b1 = P(x + w, y, z);
      const b2 = P(x + w, y + d, z);
      const b3 = P(x, y + d, z);
      const t0 = P(x, y, z + h);
      const t1 = P(x + w, y, z + h);
      const t2 = P(x + w, y + d, z + h);
      const t3 = P(x, y + d, z + h);

      ctx.beginPath();
      ctx.moveTo(b3.x, b3.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.lineTo(t2.x, t2.y);
      ctx.lineTo(t3.x, t3.y);
      ctx.closePath();
      ctx.fillStyle = left;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.lineTo(t2.x, t2.y);
      ctx.lineTo(t1.x, t1.y);
      ctx.closePath();
      ctx.fillStyle = right;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(t0.x, t0.y);
      ctx.lineTo(t1.x, t1.y);
      ctx.lineTo(t2.x, t2.y);
      ctx.lineTo(t3.x, t3.y);
      ctx.closePath();
      ctx.fillStyle = top;
      ctx.fill();

      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(t2.x, t2.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.stroke();
      }
      ctx.restore();
    },

    /**
     * Quick vertical cylinder (legacy look). For anything that must look like the real object,
     * build it with iso.mesh().lathe(...) instead.
     */
    drawCylinder(ctx, opts) {
      const {
        x = 0,
        y = 0,
        z = 0,
        r = 42,
        h = 90,
        top = '#E2E8F0',
        sideLight = '#94A3B8',
        sideDark = '#334155',
        stroke = 'rgba(255,255,255,0.28)',
      } = opts;
      const P = projectorOf(opts);
      const scale = zoomOf(opts);
      const bot = P(x, y, z);
      const topC = P(x, y, z + h);
      const rx = r * ISO_COS * scale;
      const ry = r * ISO_SIN * scale;

      ctx.save();
      const grad = ctx.createLinearGradient(bot.x - rx, bot.y, bot.x + rx, bot.y);
      grad.addColorStop(0, sideDark);
      grad.addColorStop(0.32, sideLight);
      grad.addColorStop(0.62, sideDark);
      grad.addColorStop(1, '#0F172A');

      ctx.beginPath();
      ctx.ellipse(bot.x, bot.y, rx, ry, 0, 0, Math.PI);
      ctx.lineTo(topC.x - rx, topC.y);
      ctx.ellipse(topC.x, topC.y, rx, ry, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(topC.x, topC.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = top;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    },

    /** Glowing energy/data pulses travelling between two 3D points (accepts { cam } too). */
    drawFlow(ctx, { from, to, t, speed = 0.65, count = 3, color = '#5CE1E6', width = 4, dashed = true, ...rest } = {}) {
      const P = projectorOf(rest);
      const a = P(from[0], from[1], from[2] || 0);
      const b = P(to[0], to[1], to[2] || 0);
      ctx.save();
      if (dashed) {
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = width * 0.75;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      for (let i = 0; i < count; i++) {
        const p = (((t * speed) + i / count) % 1 + 1) % 1;
        const px = lerp(a.x, b.x, p);
        const py = lerp(a.y, b.y, p);
        ctx.globalAlpha = Math.sin(p * Math.PI);
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(px, py, width * 1.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    /** Painter's algorithm sort key for isometric objects: back-to-front rendering. */
    sortPainter(items) {
      return [...items].sort((a, b) => (a.x + a.y + (a.z || 0) * 0.01) - (b.x + b.y + (b.z || 0) * 0.01));
    },

    // Realism engine
    camera,
    cameraPath,
    xform,
    mesh,
    mat,
    materials: MATERIALS,
    profile,
    setLight,
    light: LIGHT,
    shadeNormal: (n, m) => cssOf(shadeNormal(v3.norm(n), m)),
    shade,
    drawPlume,
    drawSmoke,
    drawGlow,
    drawContactShadow,
    starfield,
    speedLines,
    v3,
  };

  /* ---------- Deterministic Style Helpers (Paper Cutout, Blueprint, Editorial, Infographic) ---------- */
  const gfx = {
    /** Injects SVG filters (#paper-cutout die-cut border + drop shadow, and #paper-grain fiber overlay). */
    ensurePaperFilters({ border = 7, borderColor = '#FFFDF7', shadowBlur = 10, shadowDx = 6, shadowDy = 10, shadowOpacity = 0.38 } = {}) {
      if (typeof document === 'undefined' || !document.body) return;
      if (document.getElementById('gerak-style-defs')) return;
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.id = 'gerak-style-defs';
      svg.setAttribute('width', '0');
      svg.setAttribute('height', '0');
      svg.style.position = 'absolute';
      svg.style.pointerEvents = 'none';
      const defs = document.createElementNS(ns, 'defs');
      defs.innerHTML =
        `<filter id="paper-cutout" x="-15%" y="-15%" width="135%" height="135%">` +
        `<feMorphology in="SourceAlpha" operator="dilate" radius="${border}" result="dilated"/>` +
        `<feFlood flood-color="${borderColor}" result="edgeColor"/>` +
        `<feComposite in="edgeColor" in2="dilated" operator="in" result="whiteEdge"/>` +
        `<feMerge result="sticker"><feMergeNode in="whiteEdge"/><feMergeNode in="SourceGraphic"/></feMerge>` +
        `<feDropShadow dx="${shadowDx}" dy="${shadowDy}" stdDeviation="${shadowBlur}" flood-color="#000000" flood-opacity="${shadowOpacity}"/>` +
        `</filter>` +
        `<filter id="paper-grain" x="0" y="0" width="100%" height="100%">` +
        `<feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" seed="17" result="grain"/>` +
        `<feColorMatrix type="matrix" values="0 0 0 0 0.95  0 0 0 0 0.91  0 0 0 0 0.84  0 0 0 0.08 0" in="grain"/>` +
        `</filter>`;
      svg.appendChild(defs);
      document.body.appendChild(svg);
    },

    /** Draws a crisp architectural/CAD blueprint grid with major divisions and optional ruler ticks. */
    drawBlueprintGrid(ctx, { width = 1080, height = 1920, step = 48, major = 4, color = 'rgba(126,208,232,0.07)', majorColor = 'rgba(126,208,232,0.16)', ticks = true } = {}) {
      ctx.save();
      ctx.lineWidth = 1;
      for (let x = 0, i = 0; x <= width; x += step, i++) {
        ctx.strokeStyle = i % major === 0 ? majorColor : color;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
        ctx.stroke();
      }
      for (let y = 0, j = 0; y <= height; y += step, j++) {
        ctx.strokeStyle = j % major === 0 ? majorColor : color;
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
        ctx.stroke();
      }
      if (ticks) {
        ctx.strokeStyle = majorColor;
        ctx.lineWidth = 1.5;
        for (let x = 24; x < width - 24; x += step) {
          const len = (Math.round(x / step) % major === 0) ? 14 : 7;
          ctx.beginPath();
          ctx.moveTo(x, 18); ctx.lineTo(x, 18 + len);
          ctx.moveTo(x, height - 18); ctx.lineTo(x, height - 18 - len);
          ctx.stroke();
        }
      }
      ctx.restore();
    },

    /** Draws deterministic 1-to-N phase sine waveforms (e.g., 3-phase AC power or audio wave). */
    drawWaveform(ctx, { x = 80, y = 900, w = 920, h = 160, t = 0, phases = 1, freq = 3, speed = 2.4, colors = ['#5CE1E6', '#FCD966', '#86EFAC'], lineWidth = 3.5, progress = 1 } = {}) {
      const p = clamp(progress);
      if (p <= 0.005) return;
      const maxW = w * p;
      const cy = y + h / 2;
      const amp = h * 0.38;
      const samples = 120;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = lineWidth;
      for (let ph = 0; ph < phases; ph++) {
        const col = colors[ph % colors.length];
        const phaseOff = (ph * Math.PI * 2) / Math.max(1, phases);
        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const u = i / samples;
          const px = x + u * maxW;
          const py = cy + Math.sin(u * Math.PI * 2 * freq - t * speed + phaseOff) * amp;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    },

    /** Draws deterministic color-transitioning airflow/electron/photon streaks from `from` to `to`. */
    drawParticleStream(ctx, { from = [120, 900], to = [960, 900], t = 0, count = 18, speed = 0.7, spread = 18, colorStart = '#5CE1E6', colorEnd = '#FF8C42', length = 26, width = 4, seed = 11 } = {}) {
      const rng = makeRng(seed);
      const dx = to[0] - from[0];
      const dy = to[1] - from[1];
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const nx = -uy;
      const ny = ux;
      const cA = linOf(colorStart);
      const cB = linOf(colorEnd);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = width;
      for (let i = 0; i < count; i++) {
        const off = rng();
        const lane = (rng() * 2 - 1) * spread;
        const p = (((t * speed + off) % 1) + 1) % 1;
        const px = lerp(from[0], to[0], p) + nx * lane;
        const py = lerp(from[1], to[1], p) + ny * lane;
        const col = cssOf([lerp(cA[0], cB[0], p), lerp(cA[1], cB[1], p), lerp(cA[2], cB[2], p)], Math.sin(p * Math.PI) * 0.92);
        ctx.strokeStyle = col;
        ctx.beginPath();
        ctx.moveTo(px - ux * length * 0.5, py - uy * length * 0.5);
        ctx.lineTo(px + ux * length * 0.5, py + uy * length * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    },

    /** Draws a crisp 45° elbow callout pin with pulsing anchor dot and safe-margin label card. */
    drawCalloutPin(ctx, { x, y, label, sublabel = '', side = 'right', dx = 72, dy = -56, shelf = 175, progress = 1, accent = '#67E8F9', font = '"JetBrains Mono", monospace', bg = 'rgba(8,15,29,0.84)', bounds = [72, 1008, 220, 1460] } = {}) {
      const raw = clamp(progress);
      if (raw <= 0.02) return;
      const p = ease.outExpo(raw);
      const dir = side === 'right' ? 1 : -1;
      const [minX, maxX, minY, maxY] = bounds;
      const elbowX = clamp(x + dir * dx, minX + 48, maxX - 48);
      const elbowY = clamp(y + dy, minY, maxY);
      const endX = clamp(elbowX + dir * shelf, minX, maxX);

      ctx.save();
      ctx.globalAlpha = p;
      ctx.fillStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(226,232,240,0.86)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(lerp(x, elbowX, p), lerp(y, elbowY, p));
      if (p > 0.4) {
        const p2 = clamp((p - 0.4) / 0.6);
        ctx.lineTo(lerp(elbowX, endX, p2), elbowY);
      }
      ctx.stroke();

      if (p > 0.55) {
        const tp = clamp((p - 0.55) / 0.45);
        ctx.globalAlpha = tp;
        ctx.textAlign = side === 'right' ? 'left' : 'right';
        const tx = side === 'right' ? elbowX + 10 : elbowX - 10;

        ctx.font = `700 22px ${font}`;
        const w1 = ctx.measureText(label).width;
        ctx.font = `500 18px ${font}`;
        const w2 = sublabel ? ctx.measureText(sublabel).width : 0;
        const boxW = Math.max(w1, w2) + 22;
        const bx = clamp(side === 'right' ? elbowX + 2 : elbowX - boxW - 2, minX, maxX - boxW);

        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(bx, elbowY - 40, boxW, sublabel ? 60 : 34, 8);
        ctx.fill();

        ctx.fillStyle = accent;
        ctx.font = `700 22px ${font}`;
        ctx.fillText(label, clamp(tx, bx + 10, bx + boxW - 10), elbowY - 14);
        if (sublabel) {
          ctx.fillStyle = '#CBD5E1';
          ctx.font = `500 18px ${font}`;
          ctx.fillText(sublabel, clamp(tx, bx + 10, bx + boxW - 10), elbowY + 12);
        }
      }
      ctx.restore();
    },

    /** Draws a warm volumetric theatrical spotlight cone for paper-cutout and stage scenes. */
    drawSpotlight(ctx, { x0 = 540, y0 = -60, x1 = 540, y1 = 1520, spread = 290, color = 'rgba(255,240,195,0.22)', intensity = 1 } = {}) {
      if (intensity <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = clamp(intensity);
      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, color);
      grad.addColorStop(0.75, color);
      grad.addColorStop(1, 'rgba(255,240,195,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x0 - 26, y0);
      ctx.lineTo(x0 + 26, y0);
      ctx.lineTo(x1 + spread, y1);
      ctx.lineTo(x1 - spread, y1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },

    /** Draws deterministic paper/parchment fiber strokes and subtle warm grain specks. */
    drawParchmentGrain(ctx, { width = 1080, height = 1920, seed = 9, opacity = 0.09, tint = '#5C4028', fibers = 120 } = {}) {
      const rng = makeRng(seed);
      ctx.save();
      ctx.strokeStyle = tint;
      ctx.fillStyle = tint;
      ctx.globalAlpha = opacity;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < fibers; i++) {
        const fx = rng() * width;
        const fy = rng() * height;
        const len = 8 + rng() * 26;
        const ang = rng() * Math.PI;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
        ctx.stroke();
      }
      for (let i = 0; i < fibers * 2; i++) {
        ctx.fillRect(rng() * width, rng() * height, 2, 2);
      }
      ctx.restore();
    },
  };

  /* ---------- Deterministic Data Visualisation Helpers (Infographic) ---------- */
  const chart = {
    /** Formats numbers consistently for tabular-nums counters. */
    formatNum(val, { locale = 'id-ID', decimals = 0, prefix = '', suffix = '' } = {}) {
      const n = Number(val) || 0;
      const formatted = n.toLocaleString(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
      return `${prefix}${formatted}${suffix}`;
    },

    /** Draws an animated rounded bar with optional highlighted ideal-zone band. */
    drawBar(ctx, { x, y, w, h, value, max = 100, progress = 1, color = '#38BDF8', trackColor = 'rgba(255,255,255,0.08)', radius = 10, idealRange = null, idealColor = 'rgba(16,185,129,0.24)' } = {}) {
      const p = clamp(progress);
      const ratio = clamp(value / Math.max(1e-6, max)) * p;
      ctx.save();
      ctx.fillStyle = trackColor;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();

      if (Array.isArray(idealRange) && idealRange.length === 2) {
        const ix0 = x + w * clamp(idealRange[0] / Math.max(1e-6, max));
        const ix1 = x + w * clamp(idealRange[1] / Math.max(1e-6, max));
        ctx.fillStyle = idealColor;
        ctx.fillRect(ix0, y, Math.max(2, ix1 - ix0), h);
      }

      const fillW = w * ratio;
      if (fillW > 1) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x, y, Math.max(radius * 1.2, fillW), h, radius);
        ctx.fill();
      }
      ctx.restore();
    },

    /** Draws an animated multi-segment donut/ring chart. */
    drawDonut(ctx, { cx, cy, r = 120, thickness = 28, segments = [], progress = 1, trackColor = 'rgba(255,255,255,0.08)', startAngle = -Math.PI / 2 } = {}) {
      const p = clamp(progress);
      const total = segments.reduce((a, s) => a + Math.max(0, Number(s.value) || 0), 0) || 1;
      ctx.save();
      ctx.lineWidth = thickness;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = trackColor;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      let cur = startAngle;
      for (const segItem of segments) {
        const val = Math.max(0, Number(segItem.value) || 0);
        const span = (val / total) * Math.PI * 2 * p;
        if (span > 0.005) {
          ctx.strokeStyle = segItem.color || '#38BDF8';
          ctx.beginPath();
          ctx.arc(cx, cy, r, cur, cur + span);
          ctx.stroke();
          cur += span;
        }
      }
      ctx.restore();
    },

    /** Draws an animated progressive line + area sparkline chart. */
    drawSparkline(ctx, { x, y, w, h, points = [], progress = 1, color = '#38BDF8', fillColor = 'rgba(56,189,248,0.18)', lineWidth = 4, showEndDot = true } = {}) {
      const p = clamp(progress);
      if (!Array.isArray(points) || points.length < 2 || p <= 0.01) return;
      const minV = Math.min(...points);
      const maxV = Math.max(...points);
      const span = maxV === minV ? 1 : maxV - minV;
      const coords = points.map((v, i) => [
        x + (i / (points.length - 1)) * w,
        y + h - ((v - minV) / span) * h,
      ]);

      const exactIdx = p * (coords.length - 1);
      const lastIdx = Math.floor(exactIdx);
      const frac = exactIdx - lastIdx;
      const drawn = coords.slice(0, lastIdx + 1);
      if (lastIdx < coords.length - 1) {
        drawn.push([
          lerp(coords[lastIdx][0], coords[lastIdx + 1][0], frac),
          lerp(coords[lastIdx][1], coords[lastIdx + 1][1], frac),
        ]);
      }

      ctx.save();
      if (fillColor && drawn.length >= 2) {
        ctx.fillStyle = fillColor;
        ctx.beginPath();
        ctx.moveTo(drawn[0][0], y + h);
        for (const pt of drawn) ctx.lineTo(pt[0], pt[1]);
        ctx.lineTo(drawn[drawn.length - 1][0], y + h);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      drawn.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
      ctx.stroke();

      if (showEndDot && drawn.length) {
        const endPt = drawn[drawn.length - 1];
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(endPt[0], endPt[1], lineWidth * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
  };

  /* ---------- Deterministic Cute Cartoon & Character Acting Helpers ---------- */
  const cartoon = {
    /** Area-preserving squash-and-stretch for bouncy hops and breathing. */
    squash(t, period = 0.7, amp = 0.12) {
      const s = Math.sin((t / Math.max(0.05, period)) * Math.PI * 2);
      const sy = 1 + s * amp;
      const sx = 1 / sy;
      const ty = Math.max(0, s) * -amp * 120;
      return { sx, sy, ty };
    },

    /** Deterministic blink openness [0..1] (1 = open, 0 = closed) every `interval` seconds. */
    blink(t, interval = 3.2, dur = 0.14) {
      const cyc = ((t % interval) + interval) % interval;
      const start = Math.max(0, interval - dur);
      if (cyc < start) return 1;
      const u = clamp((cyc - start) / Math.max(0.02, dur));
      return clamp(1 - Math.sin(u * Math.PI));
    },

    /** Voiceover-synced lip-sync openness [0..1] from TIMINGS.words array. */
    mouthOpen(t, words = []) {
      if (!Array.isArray(words) || !words.length) return 0;
      const active = words.some((w) => t >= w.start - 0.02 && t <= w.end + 0.03);
      if (!active) return 0;
      return clamp(0.28 + 0.72 * Math.abs(Math.sin(t * 22)));
    },

    /** Pop-in comic speech bubble with thick ink border, comic shadow, tail, and wrapped text. */
    drawSpeechBubble(
      ctx,
      {
        x = 540,
        y = 480,
        w = 360,
        h = 130,
        tailX,
        tailY,
        text = '',
        progress = 1,
        fill = '#FFFFFF',
        stroke = '#1E1B4B',
        strokeWidth = 6,
        textColor = '#1E1B4B',
        font = '800 32px "Baloo 2", sans-serif',
        radius = 34,
      } = {},
    ) {
      const raw = clamp(progress);
      if (raw <= 0.02) return;
      const sc = ease.outBack(raw, 1.45);
      const tx = tailX !== undefined ? tailX : x;
      const ty = tailY !== undefined ? tailY : y + h * 0.5 + 48;
      const bx = x - w / 2;
      const by = y - h / 2;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sc, sc);
      ctx.translate(-x, -y);

      // Offset comic shadow
      ctx.fillStyle = 'rgba(30, 27, 75, 0.24)';
      ctx.beginPath();
      ctx.roundRect(bx + 8, by + 10, w, h, radius);
      ctx.fill();

      // Tail polygon behind bubble fill
      const baseClampedX = clamp(tx, bx + 48, bx + w - 48);
      const isBelow = ty >= y;
      const baseY = isBelow ? by + h - 4 : by + 4;
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(baseClampedX - 22, baseY);
      ctx.lineTo(tx, ty);
      ctx.lineTo(baseClampedX + 22, baseY);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();

      // Main rounded bubble
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(bx, by, w, h, radius);
      ctx.fill();
      ctx.stroke();

      // Re-fill tail interior to cover seam
      ctx.beginPath();
      ctx.moveTo(baseClampedX - 18, baseY + (isBelow ? -strokeWidth * 0.6 : strokeWidth * 0.6));
      ctx.lineTo(tx, ty);
      ctx.lineTo(baseClampedX + 18, baseY + (isBelow ? -strokeWidth * 0.6 : strokeWidth * 0.6));
      ctx.closePath();
      ctx.fill();

      // Wrapped text
      if (text) {
        ctx.font = font;
        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const maxTextW = w - 44;
        const wordsArr = String(text).split(/\s+/);
        const lines = [];
        let cur = '';
        for (const wd of wordsArr) {
          const test = cur ? `${cur} ${wd}` : wd;
          if (ctx.measureText(test).width > maxTextW && cur) {
            lines.push(cur);
            cur = wd;
          } else {
            cur = test;
          }
        }
        if (cur) lines.push(cur);
        const lineH = 38;
        const startY = y - ((lines.length - 1) * lineH) / 2;
        lines.forEach((ln, idx) => ctx.fillText(ln, x, startY + idx * lineH));
      }
      ctx.restore();
    },

    /** Floating cartoon emotion FX ('sparkle' | 'sweat' | 'idea' | 'heart' | 'music') with thick ink outline. */
    drawReactionFx(ctx, { kind = 'sparkle', x = 540, y = 600, t = 0, progress = 1, size = 34, color } = {}) {
      const raw = clamp(progress);
      if (raw <= 0.02) return;
      const pop = ease.outBack(raw, 1.4);
      const bob = Math.sin(t * 5.2) * 5;
      const stroke = '#1E1B4B';

      ctx.save();
      ctx.translate(x, y + (kind === 'sweat' ? ((t * 28) % 18) : bob));
      ctx.scale(pop, pop);
      ctx.lineWidth = Math.max(3.5, size * 0.14);
      ctx.strokeStyle = stroke;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (kind === 'sparkle') {
        const pulse = 1 + Math.sin(t * 8) * 0.12;
        ctx.scale(pulse, pulse);
        ctx.fillStyle = color || '#FDE047';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? size : size * 0.34;
          const a = (i * Math.PI) / 4;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (kind === 'sweat') {
        ctx.fillStyle = color || '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.85);
        ctx.bezierCurveTo(size * 0.65, -size * 0.05, size * 0.65, size * 0.78, 0, size * 0.78);
        ctx.bezierCurveTo(-size * 0.65, size * 0.78, -size * 0.65, -size * 0.05, 0, -size * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (kind === 'idea') {
        ctx.fillStyle = color || '#FDE047';
        ctx.beginPath();
        ctx.arc(0, -size * 0.18, size * 0.56, Math.PI * 0.75, Math.PI * 0.25, false);
        ctx.lineTo(size * 0.26, size * 0.45);
        ctx.lineTo(-size * 0.26, size * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Base cap
        ctx.fillStyle = '#94A3B8';
        ctx.beginPath();
        ctx.roundRect(-size * 0.24, size * 0.46, size * 0.48, size * 0.24, 5);
        ctx.fill();
        ctx.stroke();
        // Rays
        ctx.strokeStyle = color || '#FDE047';
        for (let i = -2; i <= 2; i++) {
          const a = -Math.PI / 2 + i * 0.48;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * size * 0.78, -size * 0.18 + Math.sin(a) * size * 0.78);
          ctx.lineTo(Math.cos(a) * size * 1.12, -size * 0.18 + Math.sin(a) * size * 1.12);
          ctx.stroke();
        }
      } else if (kind === 'heart') {
        ctx.fillStyle = color || '#FB7185';
        const s = size * 0.72;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.85);
        ctx.bezierCurveTo(-s * 1.35, s * 0.05, -s * 1.15, -s * 1.05, 0, -s * 0.32);
        ctx.bezierCurveTo(s * 1.15, -s * 1.05, s * 1.35, s * 0.05, 0, s * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (kind === 'music') {
        ctx.fillStyle = color || '#A78BFA';
        ctx.beginPath();
        ctx.ellipse(-size * 0.2, size * 0.45, size * 0.34, size * 0.24, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(size * 0.08, size * 0.4);
        ctx.lineTo(size * 0.08, -size * 0.72);
        ctx.quadraticCurveTo(size * 0.68, -size * 0.56, size * 0.56, -size * 0.12);
        ctx.stroke();
      }
      ctx.restore();
    },

    /** Rotating comic radial sunburst backdrop for joyful reveal/punchline scenes. */
    drawSunburst(ctx, { cx = 540, cy = 860, r = 1150, rays = 14, t = 0, speed = 0.16, color = 'rgba(255,255,255,0.14)' } = {}) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * speed);
      ctx.fillStyle = color;
      const step = (Math.PI * 2) / Math.max(2, rays);
      for (let i = 0; i < rays; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.46;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
        ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    },
  };

  /* ---------- Deterministic Knitted Wool, Yarn & Felt Stop-Motion Helpers ---------- */
  const wool = {
    /** Injects #wool-fuzzy SVG filter (fuzzy yarn edges + plush drop shadow) and #wool-stitch pattern. */
    ensureWoolFilters({ fuzz = 3.8, shadowBlur = 8, shadowDx = 4, shadowDy = 8, shadowOpacity = 0.28 } = {}) {
      if (typeof document === 'undefined' || !document.body) return;
      if (document.getElementById('gerak-wool-defs')) return;
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.id = 'gerak-wool-defs';
      svg.setAttribute('width', '0');
      svg.setAttribute('height', '0');
      svg.style.position = 'absolute';
      svg.style.pointerEvents = 'none';
      const defs = document.createElementNS(ns, 'defs');
      defs.innerHTML =
        `<filter id="wool-fuzzy" x="-15%" y="-15%" width="135%" height="135%">` +
        `<feTurbulence type="fractalNoise" baseFrequency="0.065" numOctaves="3" seed="11" result="fiber"/>` +
        `<feDisplacementMap in="SourceGraphic" in2="fiber" scale="${fuzz}" xChannelSelector="R" yChannelSelector="G" result="fuzzy"/>` +
        `<feDropShadow in="fuzzy" dx="${shadowDx}" dy="${shadowDy}" stdDeviation="${shadowBlur}" flood-color="#1E130B" flood-opacity="${shadowOpacity}"/>` +
        `</filter>` +
        `<pattern id="wool-stitch" width="16" height="14" patternUnits="userSpaceOnUse">` +
        `<path d="M2,3 Q5,11 8,12 Q11,11 14,3" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2" stroke-linecap="round"/>` +
        `</pattern>`;
      svg.appendChild(defs);
      document.body.appendChild(svg);
    },

    /** Quantizes time to an authentic handcrafted stop-motion framerate (default 12 fps). */
    stopMotionT(t, fps = 12) {
      const f = Math.max(1, fps);
      return Math.floor(Math.max(0, t) * f) / f;
    },

    /** Draws staggered rows of V-shaped knitted stockinette stitches over a canvas region. */
    drawKnitTexture(ctx, { x = 0, y = 0, w = 1080, h = 1920, cell = 22, color = '#8C6D53', opacity = 0.14, lineWidth = 2 } = {}) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = opacity;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const rowH = cell * 0.78;
      let row = 0;
      for (let py = y; py <= y + h + rowH; py += rowH, row++) {
        const offset = (row % 2) * (cell * 0.5);
        for (let px = x - cell + offset; px <= x + w + cell; px += cell) {
          ctx.beginPath();
          ctx.moveTo(px + cell * 0.2, py + rowH * 0.15);
          ctx.quadraticCurveTo(px + cell * 0.35, py + rowH * 0.72, px + cell * 0.5, py + rowH * 0.88);
          ctx.quadraticCurveTo(px + cell * 0.65, py + rowH * 0.72, px + cell * 0.8, py + rowH * 0.15);
          ctx.stroke();
        }
      }
      ctx.restore();
    },

    /** Progressively draws a braided twisted wool yarn strand along `points` with stray fuzz fibers. */
    drawYarnStrand(ctx, { points = [], progress = 1, width = 10, color = '#D96B43', twistColor = 'rgba(255,248,238,0.42)', fuzz = true, seed = 13 } = {}) {
      const p = clamp(progress);
      if (!Array.isArray(points) || points.length < 2 || p <= 0.01) return;

      // Compute cumulative segment lengths
      const segLens = [0];
      let totalLen = 0;
      for (let i = 1; i < points.length; i++) {
        const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
        totalLen += d;
        segLens.push(totalLen);
      }
      if (totalLen < 1e-4) return;
      const targetLen = totalLen * p;

      const drawn = [points[0]];
      for (let i = 1; i < points.length; i++) {
        if (segLens[i] <= targetLen) {
          drawn.push(points[i]);
        } else {
          const prev = segLens[i - 1];
          const frac = clamp((targetLen - prev) / Math.max(1e-6, segLens[i] - prev));
          drawn.push([lerp(points[i - 1][0], points[i][0], frac), lerp(points[i - 1][1], points[i][1], frac)]);
          break;
        }
      }

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Soft tabletop shadow
      ctx.strokeStyle = 'rgba(30, 19, 11, 0.24)';
      ctx.lineWidth = width + 3;
      ctx.beginPath();
      drawn.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0] + 3, pt[1] + 5) : ctx.lineTo(pt[0] + 3, pt[1] + 5)));
      ctx.stroke();

      // Base wool yarn stroke
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      drawn.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
      ctx.stroke();

      // Diagonal ply twists & deterministic fuzzy hairs along the strand
      const sampleAt = (dist) => {
        for (let i = 1; i < points.length; i++) {
          if (segLens[i] >= dist) {
            const u = clamp((dist - segLens[i - 1]) / Math.max(1e-6, segLens[i] - segLens[i - 1]));
            const dx = points[i][0] - points[i - 1][0];
            const dy = points[i][1] - points[i - 1][1];
            const L = Math.hypot(dx, dy) || 1;
            return {
              x: lerp(points[i - 1][0], points[i][0], u),
              y: lerp(points[i - 1][1], points[i][1], u),
              tx: dx / L,
              ty: dy / L,
              nx: -dy / L,
              ny: dx / L,
            };
          }
        }
        return null;
      };

      const step = Math.max(6, width * 0.95);
      ctx.strokeStyle = twistColor;
      ctx.lineWidth = Math.max(1.8, width * 0.22);
      for (let d = step * 0.5; d < targetLen; d += step) {
        const s = sampleAt(d);
        if (!s) continue;
        const hw = width * 0.42;
        ctx.beginPath();
        ctx.moveTo(s.x - s.tx * hw * 0.6 - s.nx * hw, s.y - s.ty * hw * 0.6 - s.ny * hw);
        ctx.lineTo(s.x + s.tx * hw * 0.6 + s.nx * hw, s.y + s.ty * hw * 0.6 + s.ny * hw);
        ctx.stroke();
      }

      if (fuzz) {
        const rng = makeRng(seed);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.4;
        for (let d = 6; d < targetLen; d += 10) {
          const s = sampleAt(d);
          if (!s) continue;
          const side = rng() > 0.5 ? 1 : -1;
          const len = width * (0.35 + rng() * 0.45);
          const tilt = (rng() - 0.5) * 0.7;
          ctx.beginPath();
          ctx.moveTo(s.x + s.nx * side * (width * 0.42), s.y + s.ny * side * (width * 0.42));
          ctx.lineTo(
            s.x + (s.nx * side + s.tx * tilt) * (width * 0.42 + len),
            s.y + (s.ny * side + s.ty * tilt) * (width * 0.42 + len),
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    },

    /** Draws a tactile stitched sewing button (amigurumi button eyes or craft pins). */
    drawButton(ctx, { x = 540, y = 800, r = 20, color = '#4A3728', rimColor = '#6B513C', threadColor = '#FFF8EE', holes = 4 } = {}) {
      ctx.save();
      ctx.translate(x, y);

      // Soft drop shadow
      ctx.fillStyle = 'rgba(24, 15, 9, 0.32)';
      ctx.beginPath();
      ctx.arc(3, 5, r, 0, Math.PI * 2);
      ctx.fill();

      // Outer rim bevel
      ctx.fillStyle = rimColor;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Recessed inner disk
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.fill();

      // Holes + X-stitch or bar-stitch yarn thread
      const hr = Math.max(1.8, r * 0.12);
      const off = r * 0.3;
      const pts = holes === 2
        ? [[-off, 0], [off, 0]]
        : [[-off, -off], [off, -off], [-off, off], [off, off]];

      ctx.fillStyle = '#1E130B';
      for (const [hx, hy] of pts) {
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = threadColor;
      ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (holes === 2) {
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.lineTo(pts[1][0], pts[1][1]);
      } else {
        ctx.moveTo(pts[0][0], pts[0][1]);
        ctx.lineTo(pts[3][0], pts[3][1]);
        ctx.moveTo(pts[1][0], pts[1][1]);
        ctx.lineTo(pts[2][0], pts[2][1]);
      }
      ctx.stroke();
      ctx.restore();
    },

    /** Draws a cozy stitched felt fabric patch/badge with dashed blanket-stitch border. */
    drawFeltPatch(ctx, { x = 540, y = 420, w = 480, h = 130, radius = 26, fill = '#FFF8EE', stitchColor = '#C27849', tilt = -0.02, progress = 1, shadow = true } = {}) {
      const raw = clamp(progress);
      if (raw <= 0.02) return;
      const sc = ease.outBack(raw, 1.35);
      const bx = -w / 2;
      const by = -h / 2;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.scale(sc, sc);

      if (shadow) {
        ctx.fillStyle = 'rgba(30, 19, 11, 0.22)';
        ctx.beginPath();
        ctx.roundRect(bx + 6, by + 10, w, h, radius);
        ctx.fill();
      }

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(bx, by, w, h, radius);
      ctx.fill();

      // Inner dashed blanket-stitch border
      ctx.strokeStyle = stitchColor;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.roundRect(bx + 10, by + 10, w - 20, h - 20, Math.max(8, radius - 8));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    },
  };

  /* =====================================================================
   * Style kits for the newer looks. Every helper is a pure function of its inputs (and `t`), so
   * preview and MP4 export stay frame-exact.
   *   pixel   → 8-bit sprite / 16-bit pixel      print → halftone print
   *   comic   → vintage comic                    ink   → line art + ink silhouette
   *   soft    → soft 3D (clay / toy render)      flat  → flat cartoon
   *   lowpoly → 90s low poly (on top of iso.mesh)
   * ===================================================================== */

  const scratchCanvases = new Map();
  function scratchCanvas(key, w, h) {
    let c = scratchCanvases.get(key);
    if (!c) {
      c = document.createElement('canvas');
      scratchCanvases.set(key, c);
    }
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    return c;
  }

  /** A coarse surface you draw on in normal stage coordinates (1080×1920 …); it lands scale× coarser. */
  function lowRes(key, ctx, { scale = 4, width = 1080, height = 1920 } = {}) {
    const w = Math.max(1, Math.round(width / scale));
    const h = Math.max(1, Math.round(height / scale));
    const canvas = scratchCanvas(key, w, h);
    const c = canvas.getContext('2d', { willReadFrequently: true });
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.imageSmoothingEnabled = false;
    c.setTransform(w / width, 0, 0, h / height, 0, 0);
    return { canvas, ctx: c, w, h, scale, width, height };
  }

  const clampByte = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

  /**
   * Fine film / paper grain over the whole frame (cached noise tile, deterministic).
   * animate: true re-rolls the grain 12× per second like real film.
   */
  function grainLayer(ctx, { opacity = 0.08, t = 0, animate = false, seed = 7, width = 1080, height = 1920, mode = 'overlay' } = {}) {
    const tile = scratchCanvas('grain-' + seed, 192, 192);
    if (!tile._ready) {
      const g = tile.getContext('2d');
      const img = g.createImageData(192, 192);
      const rng = makeRng(seed);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = 128 + (rng() - 0.5) * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      tile._ready = true;
    }
    const f = animate ? Math.floor(t * 12) : 0;
    const ox = animate ? Math.floor((hash1(f, seed) * 0.5 + 0.5) * 192) : 0;
    const oy = animate ? Math.floor((hash1(f, seed + 1) * 0.5 + 0.5) * 192) : 0;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = mode;
    const pat = ctx.createPattern(tile, 'repeat');
    ctx.translate(-ox, -oy);
    ctx.fillStyle = pat;
    ctx.fillRect(ox, oy, width, height);
    ctx.restore();
  }

  /* ---------- pixel: 8-bit sprite & 16-bit pixel ---------- */
  // House palettes tuned for each era's feel (not copied from any console or fantasy console).
  const PIXEL_PALETTES = {
    eightBit: ['#0B0B14', '#22223B', '#3A4BA8', '#4FA4F7', '#9BE7FF', '#F4F4F0', '#A3A7B5', '#5A5D6E', '#7A1F3D', '#E0364F', '#FF8A3D', '#FFD447', '#2E9E48', '#93E04C', '#8C5430', '#F2B48A'],
    sixteenBit: [
      '#0E0F1F', '#1B1E3D', '#2B3466', '#3E5194', '#5B78C4', '#8AA6E8', '#C4D6FF',
      '#12301F', '#1F5A35', '#2F8A45', '#5DB84E', '#A2DE6A',
      '#2E1D16', '#5A3526', '#8A5636', '#B98050', '#E0B07A', '#F6DDB0',
      '#5C1630', '#9C2440', '#D8434A', '#F27A4A', '#FFB35A', '#FFE27A',
      '#3A1F52', '#6B3A8C', '#A866C4', '#1E6F7A', '#4FC1C0',
      '#F7F4EA', '#9A9AA8', '#55566A',
    ],
    handheld: ['#0F2A1B', '#3C6B3A', '#8BAC4F', '#D6E59A'],
  };
  const paletteMemo = new Map();
  function paletteOf(p) {
    const key = Array.isArray(p) ? p.join(',') : String(p);
    let e = paletteMemo.get(key);
    if (!e) {
      const list = Array.isArray(p) ? p : PIXEL_PALETTES[p] || PIXEL_PALETTES.sixteenBit;
      e = { rgb: list.map(parseColor), memo: new Map() };
      paletteMemo.set(key, e);
    }
    return e;
  }
  function nearestColor(pal, r, g, b) {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let idx = pal.memo.get(key);
    if (idx === undefined) {
      let best = Infinity;
      idx = 0;
      for (let i = 0; i < pal.rgb.length; i++) {
        const c = pal.rgb[i];
        const dr = r - c[0];
        const dg = g - c[1];
        const db = b - c[2];
        const rm = (r + c[0]) / 2;
        // "redmean" weighting: cheap and much closer to perceived distance than plain RGB.
        const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
        if (d < best) {
          best = d;
          idx = i;
        }
      }
      pal.memo.set(key, idx);
    }
    return pal.rgb[idx];
  }
  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function quantizeImage(img, pal, dither) {
    const d = img.data;
    const w = img.width;
    const amp = dither * 56;
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] < 128) {
          d[i + 3] = 0;
          continue;
        }
        const o = amp ? (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * amp : 0;
        const c = nearestColor(pal, clampByte(d[i] + o), clampByte(d[i + 1] + o), clampByte(d[i + 2] + o));
        d[i] = c[0];
        d[i + 1] = c[1];
        d[i + 2] = c[2];
        d[i + 3] = 255;
      }
    }
  }

  const pixel = {
    palettes: PIXEL_PALETTES,
    /** Default colour keys for pixel.art sprites (works with every palette after present()). */
    artColors: { k: '#0B0B14', w: '#F4F4F0', r: '#E0364F', p: '#FF7AA8', y: '#FFD447', o: '#FF8A3D', c: '#9BE7FF', b: '#3A4BA8', g: '#4CB648', l: '#93E04C', d: '#1F6B3A', n: '#8C5430', x: '#A3A7B5', s: '#F2B48A' },
    /** Small original sprite library. Draw with pixel.sprite(c, pixel.art.heart, { px, outline }). */
    art: {
      heart: ['.rr.rr.', 'rwrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
      coin: ['.yyyy.', 'ywyyyo', 'ywyyyo', 'ywyyyo', 'ywyyyo', 'ywyyyo', 'ywyyyo', '.oooo.'],
      coinMid: ['.yy.', 'ywyo', 'ywyo', 'ywyo', 'ywyo', 'ywyo', 'ywyo', '.oo.'],
      coinEdge: ['yo', 'yo', 'yo', 'yo', 'yo', 'yo', 'yo', 'yo'],
      star: ['....y....', '...yyy...', '...ywy...', 'yyyywyyyy', '.yyyyyyy.', '..yyyyy..', '..yyoyy..', '.yyo.oyy.', '.yo...oy.'],
      droplet: ['...c...', '..ccc..', '.ccccc.', '.cwccc.', 'cwccccc', 'cwccccb', 'cccccbb', '.cccbb.', '..bbb..'],
      cloud: ['.....wwww.......', '..wwwwwwwww.ww..', '.wwwwwwwwwwwwww.', 'wwwwwwwwwwwwwwww', 'xwwwwwwwwwwwwwwx', '.xxxxxxxxxxxxxx.'],
      bush: ['...gg..gg...', '.gggggggggg.', 'ggglggggglgg', 'gdgggdgggdgg', 'dddddddddddd'],
      pine: ['....d....', '...dgd...', '..dgggd..', '...dgd...', '..dgggd..', '.dgggggd.', '..dgggd..', '.dgggggd.', 'dgggggggd', 'ddddddddd', '....n....', '....n....'],
    },
    /**
     * pixel.buffer(ctx, { scale }) → { ctx, w, h }. Draw the whole scene into buf.ctx with normal
     * stage coordinates; it lands on a grid `scale`× coarser. Then pixel.present(ctx, buf, ...).
     * 8-bit sprite: scale 6–8. 16-bit pixel: scale 3–4.
     */
    buffer(ctx, { scale = 4, width = 1080, height = 1920, key = 'pixel' } = {}) {
      return lowRes(key, ctx, { scale, width, height });
    },
    /** Snap the buffer to a fixed palette (optional 4×4 ordered dither) and blow it up with hard edges. */
    present(ctx, buf, { palette = 'sixteenBit', dither = 0, alpha = 1 } = {}) {
      if (palette) {
        const img = buf.ctx.getImageData(0, 0, buf.w, buf.h);
        quantizeImage(img, paletteOf(palette), dither);
        buf.ctx.putImageData(img, 0, 0);
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = alpha;
      ctx.drawImage(buf.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    },
    /**
     * Sprite from ASCII rows. '.' or ' ' = transparent; other characters map through `colors`
     * ({ k: '#0B0B14', r: '#E0364F', ... }). anchor: 'center' | 'bottom' | 'topleft'.
     */
    sprite(ctx, rows, { x = 540, y = 960, px = 8, colors = pixel.artColors, flipX = false, anchor = 'center', alpha = 1, outline = null } = {}) {
      const h = rows.length;
      const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
      const ox = anchor === 'topleft' ? x : x - (w * px) / 2;
      const oy = anchor === 'center' ? y - (h * px) / 2 : anchor === 'bottom' ? y - h * px : y;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (outline) {
        // 1-pixel dark outline: the classic 16-bit sprite edge that keeps sprites readable on busy backgrounds.
        ctx.fillStyle = outline;
        for (let r = 0; r < h; r++) {
          const row = rows[r];
          for (let c = 0; c < row.length; c++) {
            if (!colors[row[c]]) continue;
            const cx = flipX ? w - 1 - c : c;
            const bx = Math.round(ox + cx * px);
            const by = Math.round(oy + r * px);
            ctx.fillRect(bx - px, by, px * 3, px);
            ctx.fillRect(bx, by - px, px, px * 3);
          }
        }
      }
      for (let r = 0; r < h; r++) {
        const row = rows[r];
        for (let c = 0; c < row.length; c++) {
          const col = colors[row[c]];
          if (!col) continue;
          const cx = flipX ? w - 1 - c : c;
          ctx.fillStyle = col;
          ctx.fillRect(Math.round(ox + cx * px), Math.round(oy + r * px), px, px);
        }
      }
      ctx.restore();
      return { x: ox, y: oy, w: w * px, h: h * px };
    },
    /** Animation frame index at a retro frame rate: pixel.frame(t, 8, 4) → 0, 1, 2, 3, 0 … */
    frame(t, fps = 8, count = 2) {
      return Math.floor(t * fps) % count;
    },
    /** Hold time on a low frame rate so motion steps like an old console (8-bit ≈ 10, 16-bit ≈ 15). */
    step(t, fps = 12) {
      return Math.floor(t * fps) / fps;
    },
    /** Snap a coordinate to the pixel grid so sprites never sit between pixels. */
    snap(v, px = 8) {
      return Math.round(v / px) * px;
    },
    /** Retro diamond-tile wipe. p 0 → 1 covers the screen; draw with 1 - p to reveal the next scene. */
    wipe(ctx, p, { cell = 90, color = '#0B0B14', width = 1080, height = 1920 } = {}) {
      if (p <= 0) return;
      const cols = Math.ceil(width / cell) + 1;
      const rows = Math.ceil(height / cell) + 1;
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const delay = (c + r) / (cols + rows);
          const k = clamp(p * 2 - delay);
          if (k <= 0) continue;
          const s = k * cell;
          const cx = c * cell;
          const cy = r * cell;
          ctx.moveTo(cx, cy - s);
          ctx.lineTo(cx + s, cy);
          ctx.lineTo(cx, cy + s);
          ctx.lineTo(cx - s, cy);
          ctx.closePath();
        }
      }
      ctx.fill();
      ctx.restore();
    },
    /** CRT scanlines + soft vignette. Use for 16-bit; keep 8-bit crisp without it. */
    scanlines(ctx, { opacity = 0.14, gap = 4, vignette = 0.35, width = 1080, height = 1920 } = {}) {
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${opacity})`;
      for (let y = 0; y < height; y += gap) ctx.fillRect(0, y, width, Math.max(1, gap / 2));
      if (vignette > 0) {
        const g = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.hypot(width, height) * 0.6);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, `rgba(0,0,0,${vignette})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();
    },
  };

  /* ---------- print: halftone ---------- */
  // Typical risograph drum colours (approximations, not brand swatches). Order = print order.
  const RISO_INKS = {
    pinkBlue: ['#FF48B0', '#0078BF'],
    pinkBlueYellow: ['#FFE800', '#FF48B0', '#0078BF'],
    tealOrange: ['#FF6C2F', '#00838A'],
    greenRed: ['#00A95C', '#FF665E'],
  };
  const PRINT_INKS = { cyan: '#00A0D8', magenta: '#E33B86', yellow: '#FFD23A', key: '#1D1B22', paper: '#F3EBD7', spot: '#E3463B' };
  function sampler(buf) {
    const img = buf.ctx.getImageData(0, 0, buf.w, buf.h).data;
    const kx = buf.w / buf.width;
    const ky = buf.h / buf.height;
    return (x, y) => {
      const sx = Math.min(buf.w - 1, Math.max(0, Math.floor(x * kx)));
      const sy = Math.min(buf.h - 1, Math.max(0, Math.floor(y * ky)));
      const i = (sy * buf.w + sx) * 4;
      const a = img[i + 3] / 255;
      return [(img[i] / 255) * a + (1 - a), (img[i + 1] / 255) * a + (1 - a), (img[i + 2] / 255) * a + (1 - a)];
    };
  }
  function dotScreen(ctx, { width, height, cell, angle, dx = 0, dy = 0, radiusAt, texture = 0, seed = 0 }) {
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const cx = width / 2 + dx;
    const cy = height / 2 + dy;
    const n = Math.ceil(Math.hypot(width, height) / 2 / cell) + 1;
    ctx.beginPath();
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const x = cx + (i * ux - j * uy) * cell;
        const y = cy + (i * uy + j * ux) * cell;
        if (x < -cell || y < -cell || x > width + cell || y > height + cell) continue;
        let r = radiusAt(x - dx, y - dy);
        // Uneven ink take-up: each dot prints a little lighter or heavier, like a real press.
        if (texture) r *= 1 - texture * (0.5 + 0.5 * hash1(i * 7919 + j * 104729, seed + 77));
        if (r < 0.35) continue;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }

  const print = {
    inks: PRINT_INKS,
    risoInks: RISO_INKS,
    /** Paper / film grain over the finished print. */
    grain: grainLayer,
    /** Draw the full-colour scene into this buffer (stage coordinates), then print.halftone() it. */
    source(ctx, { scale = 3, width = 1080, height = 1920, key = 'print' } = {}) {
      return lowRes(key, ctx, { scale, width, height });
    },
    /**
     * Re-print the source buffer as a dot screen on paper.
     * mode: 'cmyk' (4 inks at 15/75/0/45°), 'duotone' (key + spot), 'mono' (one ink),
     *       'riso' (2–3 spot inks from `riso`, e.g. print.risoInks.pinkBlue).
     * misregister (px) shifts the plates apart like a cheap press; wobble adds a slow drift with t;
     * texture (0–0.5) makes each dot take ink unevenly.
     */
    halftone(ctx, src, { cell = 15, mode = 'cmyk', ink = PRINT_INKS.key, spot = PRINT_INKS.spot, inks = PRINT_INKS, riso = RISO_INKS.pinkBlue, paper = PRINT_INKS.paper, misregister = 1.6, wobble = 0, texture = 0.18, t = 0, gain = 1.08, width = 1080, height = 1920 } = {}) {
      const at = sampler(src);
      const maxR = cell * 0.72;
      const rOf = (v) => Math.min(maxR, cell * 0.5 * Math.SQRT2 * Math.sqrt(clamp(v * gain)));
      const deg = Math.PI / 180;
      let plates;
      if (mode === 'mono') {
        plates = [{ color: ink, angle: 45 * deg, v: (c) => 1 - (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) }];
      } else if (mode === 'duotone') {
        plates = [
          { color: spot, angle: 15 * deg, v: (c) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) },
          { color: ink, angle: 45 * deg, v: (c) => Math.pow(1 - (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]), 1.25) },
        ];
      } else if (mode === 'riso') {
        // Greedy subtractive split: each spot ink takes the share of darkness it best explains.
        const absorb = riso.map((c) => parseColor(c).map((v) => 1 - v / 255));
        const split = (c) => {
          let A = [1 - c[0], 1 - c[1], 1 - c[2]];
          return absorb.map((a) => {
            const k = clamp((A[0] * a[0] + A[1] * a[1] + A[2] * a[2]) / Math.max(1e-6, a[0] * a[0] + a[1] * a[1] + a[2] * a[2]));
            A = A.map((v, ch) => Math.max(0, v - k * a[ch]));
            return k;
          });
        };
        const angles = [15, 75, 45, 0];
        plates = riso.map((color, k) => ({ color, angle: angles[k % 4] * deg, v: (c) => split(c)[k] }));
      } else {
        const cmyk = (c) => {
          const k = 1 - Math.max(c[0], c[1], c[2]);
          if (k > 0.995) return [0, 0, 0, 1];
          return [(1 - c[0] - k) / (1 - k), (1 - c[1] - k) / (1 - k), (1 - c[2] - k) / (1 - k), k];
        };
        plates = [
          { color: inks.yellow, angle: 0, v: (c) => cmyk(c)[2] },
          { color: inks.cyan, angle: 15 * deg, v: (c) => cmyk(c)[0] },
          { color: inks.magenta, angle: 75 * deg, v: (c) => cmyk(c)[1] },
          { color: inks.key, angle: 45 * deg, v: (c) => cmyk(c)[3] },
        ];
      }
      ctx.save();
      if (paper) {
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.globalCompositeOperation = 'multiply';
      plates.forEach((pl, k) => {
        const dx = misregister * Math.cos(k * 2.1 + 0.4) + (wobble ? noise(t * 0.9, 40 + k) * wobble : 0);
        const dy = misregister * Math.sin(k * 1.7 + 1.1) + (wobble ? noise(t * 0.8, 60 + k) * wobble : 0);
        ctx.fillStyle = pl.color;
        dotScreen(ctx, { width, height, cell, angle: pl.angle, dx, dy, texture, seed: k, radiusAt: (x, y) => rOf(pl.v(at(x, y))) });
      });
      ctx.restore();
    },
    /** Flat Ben-Day screen tone (even dots) inside a rect; clip first to fill any shape. */
    screenTone(ctx, { x = 0, y = 0, w = 1080, h = 1920, cell = 14, r = 3.4, color = PRINT_INKS.magenta, angle = Math.PI / 4, alpha = 1 } = {}) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.translate(x, y);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      dotScreen(ctx, { width: w, height: h, cell, angle, radiusAt: () => r });
      ctx.restore();
    },
  };

  /* ---------- comic: vintage comic ---------- */
  const COMIC_INK = '#16141A';
  const comic = {
    /** Manga / comic focus lines: thin ink spikes converging on (x, y). Flicker at 8 fps with t. */
    focusLines(ctx, { x = 540, y = 960, r0 = 260, r1 = 1500, count = 56, seed = 4, color = '#16141A', t = 0, fps = 8, progress = 1, alpha = 1 } = {}) {
      if (progress <= 0) return;
      const f = Math.floor(t * fps);
      const rng = makeRng(seed + f * 31);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        const w = 0.004 + rng() * 0.012;
        const inner = r0 * (0.85 + rng() * 0.5) + (1 - progress) * 600;
        ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
        ctx.lineTo(x + Math.cos(a - w) * r1, y + Math.sin(a - w) * r1);
        ctx.lineTo(x + Math.cos(a + w) * r1, y + Math.sin(a + w) * r1);
        ctx.closePath();
      }
      ctx.fill();
      ctx.restore();
    },
    /** Old newsprint: warm yellowed edges, fibres, a soft crease. Draw last, over the page. */
    agePaper(ctx, { width = 1080, height = 1920, tint = '#A8742A', strength = 0.28, seed = 11, crease = true } = {}) {
      ctx.save();
      const [r, g, b] = parseColor(tint);
      const v = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.42, width / 2, height / 2, Math.hypot(width, height) * 0.62);
      v.addColorStop(0, `rgba(${r},${g},${b},0)`);
      v.addColorStop(1, `rgba(${r},${g},${b},${strength})`);
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, width, height);
      if (crease) {
        const cg = ctx.createLinearGradient(0, height * 0.49, 0, height * 0.51);
        cg.addColorStop(0, 'rgba(255,255,255,0)');
        cg.addColorStop(0.5, `rgba(${r},${g},${b},${strength * 0.45})`);
        cg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(0, height * 0.49, width, height * 0.02);
      }
      ctx.restore();
      grainLayer(ctx, { opacity: 0.1, seed, width, height });
    },
    /** Panel with a heavy ink border; draw(ctx) runs clipped inside it in stage coordinates. */
    panel(ctx, { x, y, w, h, border = 9, ink = COMIC_INK, fill = '#FFF6DF', tilt = 0, progress = 1, draw } = {}) {
      if (progress <= 0) return;
      const p = ease.outBack(clamp(progress));
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(tilt);
      ctx.scale(lerp(0.86, 1, p), lerp(0.86, 1, p));
      ctx.globalAlpha = clamp(progress * 3);
      ctx.fillStyle = ink;
      ctx.fillRect(-w / 2 + 12, -h / 2 + 12, w, h);
      ctx.beginPath();
      ctx.rect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.translate(-(x + w / 2), -(y + h / 2));
      if (draw) draw(ctx);
      ctx.restore();
      ctx.lineWidth = border;
      ctx.strokeStyle = ink;
      ctx.lineJoin = 'miter';
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    },
    /** Jagged action burst ("POW!" balloon). */
    burst(ctx, { x = 540, y = 700, r = 180, spikes = 14, inner = 0.62, fill = '#FFD23A', ink = COMIC_INK, border = 8, seed = 3, t = 0, progress = 1, rotate = 0 } = {}) {
      if (progress <= 0) return;
      const rng = makeRng(seed);
      const jit = Array.from({ length: spikes * 2 }, () => 0.82 + rng() * 0.3);
      const s = ease.outBack(clamp(progress)) * (1 + Math.sin(t * 9) * 0.02);
      const pts = [];
      for (let k = 0; k < spikes * 2; k++) {
        const a = rotate + (k / (spikes * 2)) * Math.PI * 2;
        const rr = (k % 2 ? r * inner : r) * jit[k] * s;
        pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
      }
      const trace = (ox, oy) => {
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(px + ox, py + oy) : ctx.moveTo(px + ox, py + oy)));
        ctx.closePath();
      };
      ctx.save();
      ctx.lineJoin = 'miter';
      trace(12, 12);
      ctx.fillStyle = ink;
      ctx.fill();
      trace(0, 0);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = border;
      ctx.strokeStyle = ink;
      ctx.stroke();
      ctx.restore();
    },
    /** Big sound-effect lettering with an ink outline and a stepped 3D extrude. */
    sfx(ctx, { text = 'POW!', x = 540, y = 700, size = 150, fill = '#FFD23A', ink = COMIC_INK, extrude = 10, rotate = -0.12, progress = 1, font = '"Bangers", "Impact", sans-serif' } = {}) {
      if (progress <= 0) return;
      const s = ease.outBack(clamp(progress));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotate);
      ctx.scale(s, s);
      ctx.font = `${size}px ${font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.fillStyle = ink;
      for (let i = extrude; i > 0; i -= 2) ctx.fillText(text, i, i);
      ctx.lineWidth = size * 0.11;
      ctx.strokeStyle = ink;
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = fill;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    },
    /** Rectangular yellow narration box ("MEANWHILE…"). Returns its height. */
    captionBox(ctx, { x = 80, y = 140, w = 560, text = '', fill = '#FFE38A', ink = COMIC_INK, size = 34, font = '"Comic Neue", "Comic Sans MS", sans-serif', pad = 22, progress = 1 } = {}) {
      if (progress <= 0) return 0;
      ctx.save();
      ctx.font = `700 ${size}px ${font}`;
      const words = String(text).toUpperCase().split(/\s+/);
      const lines = [];
      let line = '';
      for (const wd of words) {
        const test = line ? `${line} ${wd}` : wd;
        if (ctx.measureText(test).width > w - pad * 2 && line) {
          lines.push(line);
          line = wd;
        } else line = test;
      }
      if (line) lines.push(line);
      const lh = size * 1.22;
      const h = lines.length * lh + pad * 2;
      ctx.globalAlpha = clamp(progress * 2);
      ctx.translate(0, (1 - ease.outCubic(clamp(progress))) * -24);
      ctx.fillStyle = ink;
      ctx.fillRect(x + 8, y + 8, w, h);
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, w, h);
      ctx.lineWidth = 5;
      ctx.strokeStyle = ink;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = ink;
      ctx.textBaseline = 'top';
      lines.forEach((ln, i) => ctx.fillText(ln, x + pad, y + pad + i * lh));
      ctx.restore();
      return h;
    },
  };

  /* ---------- ink: line art & ink silhouette ---------- */
  function catmullRom(pts, steps = 8) {
    if (pts.length < 3) return pts.map((p) => [p[0], p[1]]);
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 0; s < steps; s++) {
        const u = s / steps;
        const u2 = u * u;
        const u3 = u2 * u;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    const last = pts[pts.length - 1];
    out.push([last[0], last[1]]);
    return out;
  }

  const ink = {
    /** Smooth a few control points into a dense curve (Catmull-Rom). */
    smooth: catmullRom,
    /**
     * Marker / watercolour colour block behind line art, offset from the lines (dx, dy) like a
     * quick colourist pass. progress wipes it on with a brushy edge. path: Path2D.
     */
    colorFill(ctx, path, { color = '#FFD166', dx = 10, dy = 8, progress = 1, bounds = [0, 0, 1080, 1920], alpha = 0.9, seed = 3 } = {}) {
      if (progress <= 0) return;
      const [bx, by, bw, bh] = bounds;
      const edge = bx - 40 + (bw + 80) * clamp(progress);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bx - 60, by - 60);
      for (let yy = by - 60; yy <= by + bh + 60; yy += 24) ctx.lineTo(edge + noise(yy * 0.05, seed) * 26, yy);
      ctx.lineTo(bx - 60, by + bh + 60);
      ctx.closePath();
      ctx.clip();
      ctx.translate(dx, dy);
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = color;
      ctx.fill(path);
      ctx.restore();
    },
    /** Horizontal haze band between silhouette layers (atmospheric depth). */
    mist(ctx, { y = 1300, h = 220, color = '#FDE7C3', alpha = 0.6, width = 1080 } = {}) {
      const [r, g, b] = parseColor(color);
      const grd = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
      grd.addColorStop(0, `rgba(${r},${g},${b},0)`);
      grd.addColorStop(0.5, `rgba(${r},${g},${b},${alpha})`);
      grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.save();
      ctx.fillStyle = grd;
      ctx.fillRect(0, y - h / 2, width, h);
      ctx.restore();
    },
    /** Soft god rays fanning out from a light source; they breathe slowly with t. */
    rays(ctx, { x = 540, y = 900, count = 9, length = 1500, spread = 1.1, angle = Math.PI / 2, color = '#FFF4DC', alpha = 0.16, t = 0, seed = 2 } = {}) {
      const [r, g, b] = parseColor(color);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < count; i++) {
        const a = angle - spread / 2 + (spread * (i + 0.5)) / count + noise(t * 0.3 + i, seed) * 0.04;
        const w = 0.025 + (hash1(i, seed) * 0.5 + 0.5) * 0.05;
        const k = alpha * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.8 + i * 1.7)));
        const grd = ctx.createRadialGradient(x, y, 0, x, y, length);
        grd.addColorStop(0, `rgba(${r},${g},${b},${k})`);
        grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a - w) * length, y + Math.sin(a - w) * length);
        ctx.lineTo(x + Math.cos(a + w) * length, y + Math.sin(a + w) * length);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    },
    /** Shimmering reflection streaks on water (broken horizontal lines that drift with t). */
    ripples(ctx, { x = 540, y = 1600, w = 700, h = 260, t = 0, color = '#FFF4DC', count = 22, seed = 6, alpha = 0.7 } = {}) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      for (let i = 0; i < count; i++) {
        const u = i / count;
        const yy = y + u * h;
        const len = w * (1 - u * 0.6) * (0.25 + 0.75 * (0.5 + 0.5 * hash1(i, seed)));
        const shift = noise(t * 0.6 + i * 0.37, seed) * 40;
        ctx.globalAlpha = alpha * (1 - u * 0.7);
        ctx.lineWidth = 3 + (1 - u) * 4;
        ctx.beginPath();
        ctx.moveTo(x - len / 2 + shift, yy);
        ctx.lineTo(x + len / 2 + shift, yy);
        ctx.stroke();
      }
      ctx.restore();
    },
    /**
     * Brush stroke with real pen pressure: thin entry, full belly, tapered exit.
     * progress 0 → 1 draws it on. wobble (px) + boilFps gives a hand-drawn line boil.
     */
    stroke(ctx, pts, { width = 8, color = '#14110F', taper = [0.18, 0.32], progress = 1, wobble = 0, seed = 1, t = 0, boilFps = 8, smooth = true, alpha = 1 } = {}) {
      if (progress <= 0 || !pts || pts.length < 2) return;
      const P = smooth ? catmullRom(pts) : pts;
      const acc = [0];
      for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const L = acc[acc.length - 1] || 1;
      const stop = L * clamp(progress);
      const frame = Math.floor(t * boilFps);
      const left = [];
      const right = [];
      const widthAt = (u) => {
        const a = taper[0] > 0 ? Math.sin(clamp(u / taper[0]) * Math.PI / 2) : 1;
        const b = taper[1] > 0 ? Math.sin(clamp((1 - u) / taper[1]) * Math.PI / 2) : 1;
        return width * Math.max(0.08, Math.min(a, b));
      };
      for (let i = 0; i < P.length; i++) {
        let [x, y] = P[i];
        let s = acc[i];
        if (s > stop) {
          const k = (stop - acc[i - 1]) / Math.max(1e-6, s - acc[i - 1]);
          x = lerp(P[i - 1][0], x, k);
          y = lerp(P[i - 1][1], y, k);
          s = stop;
        }
        const a = P[Math.max(0, i - 1)];
        const b = P[Math.min(P.length - 1, i + 1)];
        const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / tl;
        const ny = (b[0] - a[0]) / tl;
        const wob = wobble ? noise(s * 0.015 + frame * 7.31, seed) * wobble : 0;
        const hw = widthAt(s / L) / 2;
        left.push([x + nx * (hw + wob), y + ny * (hw + wob)]);
        right.push([x - nx * (hw - wob), y - ny * (hw - wob)]);
        if (s >= stop) break;
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      left.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },
    /** Hatching (parallel pen lines) for shade in line art; pass clip (Path2D) to keep it in a shape. */
    hatch(ctx, { x = 0, y = 0, w = 300, h = 300, angle = -0.8, gap = 12, width = 2, color = '#14110F', clip = null, jitter = 1.5, seed = 1, t = 0, boilFps = 8, progress = 1, alpha = 0.85 } = {}) {
      if (progress <= 0) return;
      ctx.save();
      if (clip) ctx.clip(clip);
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      const cx = x + w / 2;
      const cy = y + h / 2;
      const R = Math.hypot(w, h) / 2;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      const frame = Math.floor(t * boilFps);
      const n = Math.ceil((R * 2) / gap);
      const shown = Math.ceil(n * clamp(progress));
      ctx.beginPath();
      for (let i = 0; i < shown; i++) {
        const off = -R + i * gap + noise(i * 1.7 + frame * 5.3, seed) * jitter;
        const px = cx - uy * off;
        const py = cy + ux * off;
        ctx.moveTo(px - ux * R, py - uy * R);
        ctx.lineTo(px + ux * R, py + uy * R);
      }
      ctx.stroke();
      ctx.restore();
    },
    /**
     * Silhouette landscape layer (hills, ridges, forest line) filled to the bottom of the frame.
     * offset scrolls it (parallax: far layers small offset, near layers big). trees: pines per 1000px.
     */
    ridge(ctx, { y = 1400, amp = 120, freq = 0.004, seed = 1, color = '#14110F', offset = 0, detail = 4, trees = 0, treeH = 90, width = 1080, height = 1920 } = {}) {
      const yAt = (x) => y - amp * (0.5 + 0.5 * fbm((x + offset) * freq, seed, detail));
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-10, height + 10);
      for (let x = -10; x <= width + 10; x += 6) ctx.lineTo(x, yAt(x));
      ctx.lineTo(width + 10, height + 10);
      ctx.closePath();
      ctx.fill();
      if (trees > 0) {
        const spacing = 1000 / trees;
        const k0 = Math.floor((offset - 80) / spacing);
        const k1 = Math.ceil((offset + width + 80) / spacing);
        ctx.beginPath();
        for (let k = k0; k <= k1; k++) {
          const xw = k * spacing + (hash1(k, seed + 3) * 0.5 + 0.5) * spacing * 0.6;
          const sx = xw - offset;
          const th = treeH * (0.6 + 0.5 * (hash1(k, seed + 9) * 0.5 + 0.5));
          const base = yAt(sx) + 6;
          const tw = th * 0.36;
          for (let tier = 0; tier < 3; tier++) {
            const ty = base - th * (tier * 0.28);
            const ww = tw * (1 - tier * 0.22);
            ctx.moveTo(sx - ww, ty);
            ctx.lineTo(sx, ty - th * 0.46);
            ctx.lineTo(sx + ww, ty);
            ctx.closePath();
          }
          ctx.rect(sx - tw * 0.08, base - 2, tw * 0.16, 12);
        }
        ctx.fill();
      }
      ctx.restore();
    },
    /** Sky wash for silhouette scenes: vertical gradient plus an optional big sun / moon disc. */
    wash(ctx, { top = '#F7E7C6', bottom = '#E8774A', sun = null, width = 1080, height = 1920 } = {}) {
      ctx.save();
      const g = ctx.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, top);
      g.addColorStop(1, bottom);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      if (sun) {
        const { x = width / 2, y = height * 0.45, r = 170, color = '#FFF3D6', glow = 0.45 } = sun;
        const hg = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 3);
        hg.addColorStop(0, `rgba(255,245,220,${glow})`);
        hg.addColorStop(1, 'rgba(255,245,220,0)');
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
    /** Ink splatter drops (stable per seed); progress pops them in. */
    splatter(ctx, { x = 540, y = 960, r = 70, count = 14, seed = 5, color = '#14110F', progress = 1 } = {}) {
      if (progress <= 0) return;
      const rng = makeRng(seed);
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const d = r * (0.3 + rng() * 1.4);
        const rr = (2 + rng() * r * 0.16) * ease.outBack(clamp(progress * 1.4 - (i / count) * 0.4));
        if (rr <= 0) continue;
        ctx.moveTo(x + Math.cos(a) * d + rr, y + Math.sin(a) * d);
        ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rr, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    },
  };

  /* ---------- soft: soft 3D (clay / toy render) ---------- */
  const soft = {
    /** Fine grain over the render (keeps big pastel gradients from banding and looks filmic). */
    grain: grainLayer,
    /** Depth of field: draw(ctx) runs blurred (background / foreground props out of focus). */
    blur(ctx, px, draw) {
      ctx.save();
      if (px > 0) ctx.filter = `blur(${px}px)`;
      draw(ctx);
      ctx.restore();
    },
    /**
     * Cute clay character: squishy body, glossy eyes that blink and look around, blush, mouth,
     * nub arms. y is the body centre. mood: 'happy' | 'wow' | 'calm' | 'sad'. talk 0..1 opens
     * the mouth (pass cartoon.mouthOpen(t, words) for lip-sync).
     */
    character(ctx, { x = 540, y = 960, r = 170, color = '#7DD3FC', t = 0, look = [0, 0], mood = 'happy', talk = 0, blinkOffset = 0, squash = 0.05, arms = true, wave = 0, cheeks = '#FB7185', ink = '#1E1B4B', light = [-0.5, -0.65] } = {}) {
      const sq = Math.sin(t * 5.2) * squash;
      const sy = 1 + sq;
      const sx = 1 - sq * 0.8;
      const by = y + r * (1 - sy) * 0.9;
      if (arms) {
        const swing = Math.sin(t * 2.6) * 0.15;
        const armL = [x - r * 0.98 * sx, by + r * 0.25 + Math.sin(t * 2.6) * 6];
        const wa = wave ? Math.sin(t * 10) * 0.6 * wave : 0;
        const armR = [x + r * (0.98 + 0.12 * wave) * sx, by + r * (0.25 - 0.55 * wave) + wa * 20];
        soft.sphere(ctx, { x: armL[0], y: armL[1], r: r * 0.2, color: shade(color, 0.92), light, gloss: 0.3, ao: 0.1, sx: 1 + swing });
        soft.sphere(ctx, { x: armR[0], y: armR[1], r: r * 0.2, color: shade(color, 0.92), light, gloss: 0.3, ao: 0.1 });
      }
      soft.sphere(ctx, { x, y: by, r, color, light, sx, sy, gloss: 0.5 });
      const open = cartoon.blink(t + blinkOffset, 3.4, 0.16);
      const ey = by - r * 0.1;
      const ex = r * 0.34;
      for (const sgn of [-1, 1]) {
        const cx = x + sgn * ex + look[0] * r * 0.05;
        ctx.save();
        ctx.translate(cx, ey + look[1] * r * 0.04);
        ctx.scale(1, Math.max(0.08, open));
        soft.sphere(ctx, { x: 0, y: 0, r: r * 0.17, color: '#FFFFFF', light, gloss: 0.15, bounceStrength: 0, ao: 0.12 });
        soft.sphere(ctx, { x: look[0] * r * 0.06, y: look[1] * r * 0.05 + r * 0.02, r: r * 0.1, color: ink, light, gloss: 0.9, bounceStrength: 0, ao: 0 });
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.filter = `blur(${Math.max(2, r * 0.04)}px)`;
        ctx.fillStyle = cheeks;
        ctx.beginPath();
        ctx.ellipse(x + sgn * r * 0.55, by + r * 0.12, r * 0.13, r * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.fillStyle = ink;
      ctx.strokeStyle = ink;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(3, r * 0.04);
      const my = by + r * 0.2;
      if (talk > 0.05 || mood === 'wow') {
        const h = r * (mood === 'wow' ? 0.13 : 0.05 + talk * 0.1);
        ctx.beginPath();
        ctx.ellipse(x, my, r * 0.1, h, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.ellipse(x, my + h * 0.45, r * 0.06, h * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (mood === 'sad') {
        ctx.beginPath();
        ctx.arc(x, my + r * 0.1, r * 0.1, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else if (mood === 'calm') {
        ctx.beginPath();
        ctx.moveTo(x - r * 0.07, my);
        ctx.lineTo(x + r * 0.07, my);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, my - r * 0.04, r * 0.11, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
      }
      ctx.restore();
    },
    /** Puffy clay cloud built from soft spheres. s scales it (1 ≈ 300px wide). */
    cloud(ctx, { x = 540, y = 500, s = 1, color = '#FFFFFF', bounce = '#C7D2FE', light = [-0.5, -0.65] } = {}) {
      const puffs = [[-0.95, 0.2, 0.42], [0.95, 0.22, 0.4], [-0.45, -0.18, 0.58], [0.4, -0.25, 0.66], [0, 0.18, 0.6]];
      for (const [px, py, pr] of puffs) soft.sphere(ctx, { x: x + px * 120 * s, y: y + py * 120 * s, r: pr * 120 * s, color, light, gloss: 0.25, bounce, bounceStrength: 0.5, ao: 0.16 });
    },
    /** Floating bokeh orbs drifting upward: cheap ambient life for any soft-3D scene. */
    particles(ctx, { t = 0, count = 18, seed = 3, colors = ['#FFFFFF', '#FBCFE8', '#C4B5FD'], size = [5, 16], speed = 30, alpha = 0.6, width = 1080, height = 1920 } = {}) {
      const rng = makeRng(seed);
      ctx.save();
      for (let i = 0; i < count; i++) {
        const x0 = rng() * width;
        const y0 = rng() * height;
        const r = size[0] + rng() * (size[1] - size[0]);
        const c = colors[Math.floor(rng() * colors.length)];
        const ph = rng() * 10;
        const yy = (((y0 - t * speed * (0.5 + r / size[1])) % height) + height) % height;
        const xx = x0 + Math.sin(t * 0.8 + ph) * 18;
        const [cr, cg, cb] = parseColor(c);
        const g = ctx.createRadialGradient(xx - r * 0.3, yy - r * 0.3, 0, xx, yy, r);
        g.addColorStop(0, `rgba(255,255,255,${alpha})`);
        g.addColorStop(0.5, `rgba(${cr},${cg},${cb},${alpha * 0.8})`);
        g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(xx, yy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
    /** Seamless studio sweep: wall gradient flowing into a floor with a soft light pool. */
    backdrop(ctx, { top = '#ECE6FF', bottom = '#FFE3EC', floor = '#F8D7E3', floorY = 1320, pool = 'rgba(255,255,255,0.55)', width = 1080, height = 1920 } = {}) {
      ctx.save();
      const g = ctx.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, top);
      g.addColorStop(clamp(floorY / height), bottom);
      g.addColorStop(1, floor);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      const pg = ctx.createRadialGradient(width / 2, floorY + 80, 10, width / 2, floorY + 80, width * 0.7);
      pg.addColorStop(0, pool);
      pg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = pg;
      ctx.save();
      ctx.translate(width / 2, floorY + 80);
      ctx.scale(1, 0.35);
      ctx.translate(-width / 2, -(floorY + 80));
      ctx.fillRect(0, 0, width, height * 3);
      ctx.restore();
      ctx.restore();
    },
    /** Soft contact shadow under an object. Draw it before the object. */
    shadow(ctx, { x = 540, y = 1400, rx = 150, ry = 34, alpha = 0.26, blur = 18, color = '#3B2A5A' } = {}) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.filter = `blur(${blur}px)`;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    /** Lit sphere / ball / head: soft key light, coloured bounce light, gentle specular. */
    sphere(ctx, { x = 540, y = 900, r = 160, color = '#8B7CF6', light = [-0.5, -0.65], gloss = 0.55, bounce = '#FFD6E7', bounceStrength = 0.4, sx = 1, sy = 1, ao = 0.22 } = {}) {
      const [lx, ly] = light;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sx, sy);
      const g = ctx.createRadialGradient(lx * r * 0.45, ly * r * 0.45, r * 0.05, lx * r * 0.2, ly * r * 0.2, r * 1.25);
      g.addColorStop(0, shade(color, 1.28));
      g.addColorStop(0.42, color);
      g.addColorStop(1, shade(color, 0.5));
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.clip();
      if (bounceStrength > 0) {
        const bg = ctx.createRadialGradient(-lx * r * 1.05, -ly * r * 1.05, r * 0.1, -lx * r * 1.05, -ly * r * 1.05, r * 0.95);
        const [br, bgc, bb] = parseColor(bounce);
        bg.addColorStop(0, `rgba(${br},${bgc},${bb},${bounceStrength})`);
        bg.addColorStop(1, `rgba(${br},${bgc},${bb},0)`);
        ctx.fillStyle = bg;
        ctx.fillRect(-r, -r, r * 2, r * 2);
      }
      if (ao > 0) {
        // Occlusion toward the floor: the underside of a clay ball is always a little darker.
        const og = ctx.createLinearGradient(0, r * 0.15, 0, r);
        const [orr, ogg, obb] = parseColor(shade(color, 0.35));
        og.addColorStop(0, `rgba(${orr},${ogg},${obb},0)`);
        og.addColorStop(1, `rgba(${orr},${ogg},${obb},${ao})`);
        ctx.fillStyle = og;
        ctx.fillRect(-r, -r, r * 2, r * 2);
      }
      if (gloss > 0) {
        const hx = lx * r * 0.48;
        const hy = ly * r * 0.5;
        const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 0.32);
        hg.addColorStop(0, `rgba(255,255,255,${gloss})`);
        hg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = hg;
        ctx.fillRect(-r, -r, r * 2, r * 2);
      }
      ctx.restore();
    },
    /**
     * Rounded box / card / pill with toy thickness (depth px), top light and floor bounce.
     * Pass r = min(w, h) / 2 for a capsule.
     */
    roundBox(ctx, { x = 340, y = 800, w = 400, h = 260, r = 48, color = '#7DD3FC', depth = 22, gloss = 0.45, bounce = '#FFFFFF', bounceStrength = 0.18 } = {}) {
      ctx.save();
      if (depth > 0) {
        ctx.beginPath();
        ctx.roundRect(x, y + depth, w, h, r);
        ctx.fillStyle = shade(color, 0.6);
        ctx.fill();
      }
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, shade(color, 1.22));
      g.addColorStop(0.55, color);
      g.addColorStop(1, shade(color, 0.8));
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.clip();
      if (bounceStrength > 0) {
        const [br, bgc, bb] = parseColor(bounce);
        const bg = ctx.createLinearGradient(0, y + h, 0, y + h * 0.6);
        bg.addColorStop(0, `rgba(${br},${bgc},${bb},${bounceStrength})`);
        bg.addColorStop(1, `rgba(${br},${bgc},${bb},0)`);
        ctx.fillStyle = bg;
        ctx.fillRect(x, y, w, h);
      }
      if (gloss > 0) {
        ctx.beginPath();
        ctx.roundRect(x + r * 0.35, y + Math.min(14, h * 0.08), w - r * 0.7, Math.min(h * 0.22, 46), Math.min(r, 24));
        const hg = ctx.createLinearGradient(0, y, 0, y + Math.min(h * 0.3, 60));
        hg.addColorStop(0, `rgba(255,255,255,${gloss})`);
        hg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = hg;
        ctx.fill();
      }
      ctx.restore();
      ctx.restore();
    },
    /** Soft cylinder (coin, button, cup, tower): shaded side plus lighter top ellipse. */
    cylinder(ctx, { x = 540, y = 900, r = 120, h = 160, tilt = 0.32, color = '#FDBA74', gloss = 0.4 } = {}) {
      const ry = r * tilt;
      ctx.save();
      const g = ctx.createLinearGradient(x - r, 0, x + r, 0);
      g.addColorStop(0, shade(color, 0.92));
      g.addColorStop(0.3, shade(color, 1.12));
      g.addColorStop(1, shade(color, 0.55));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.lineTo(x - r, y + h);
      ctx.ellipse(x, y + h, r, ry, 0, Math.PI, 0, true);
      ctx.lineTo(x + r, y);
      ctx.closePath();
      ctx.fill();
      const tg = ctx.createRadialGradient(x - r * 0.3, y - ry * 0.3, 0, x, y, r * 1.1);
      tg.addColorStop(0, shade(color, 1.35));
      tg.addColorStop(1, shade(color, 1.05));
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      if (gloss > 0) {
        ctx.fillStyle = `rgba(255,255,255,${gloss * 0.6})`;
        ctx.fillRect(x - r * 0.62, y + ry * 0.4, r * 0.12, h * 0.8);
      }
      ctx.restore();
    },
  };

  /* ---------- flat: flat cartoon ---------- */
  const flat = {
    palettes: {
      sunny: { bg: '#FFE9C7', ink: '#22223B', primary: '#FF6B4A', secondary: '#2EC4B6', accent: '#FFC93C', soft: '#FFD6BA' },
      ocean: { bg: '#D8F3FF', ink: '#0F2D4A', primary: '#1E88E5', secondary: '#FF7A59', accent: '#FFD23F', soft: '#A7E0F5' },
      dusk: { bg: '#2B2250', ink: '#F7F1E3', primary: '#FF8C61', secondary: '#7FD1B9', accent: '#FFD166', soft: '#5B4B8A' },
      mint: { bg: '#E7F8EE', ink: '#1F2D3D', primary: '#22B07D', secondary: '#FF6F91', accent: '#FFC75F', soft: '#B8EBD0' },
    },
    /** Long flat shadow: the shape extruded along `angle` in one flat translucent colour. path: Path2D. */
    longShadow(ctx, path, { angle = Math.PI / 4, length = 380, color = 'rgba(15,23,42,0.16)', step = 3, width = 1080, height = 1920 } = {}) {
      const c = scratchCanvas('flat-long', width, height);
      const sc = c.getContext('2d');
      sc.setTransform(1, 0, 0, 1, 0, 0);
      sc.clearRect(0, 0, width, height);
      sc.globalCompositeOperation = 'source-over';
      sc.fillStyle = '#000';
      const dx = Math.cos(angle) * step;
      const dy = Math.sin(angle) * step;
      for (let i = 0; i * step <= length; i++) {
        sc.setTransform(1, 0, 0, 1, dx * i, dy * i);
        sc.fill(path);
      }
      sc.setTransform(1, 0, 0, 1, 0, 0);
      sc.globalCompositeOperation = 'source-in';
      sc.fillStyle = color;
      sc.fillRect(0, 0, width, height);
      sc.globalCompositeOperation = 'source-over';
      ctx.drawImage(c, 0, 0, width, height);
    },
    /** Two-tone flat shading: fill the shape, then a darker tone on one side of a straight cut. */
    twoTone(ctx, path, { fill = '#FF6B4A', shadow, angle = 0.6, cx = 540, cy = 960, offset = 0 } = {}) {
      ctx.save();
      ctx.fillStyle = fill;
      ctx.fill(path);
      ctx.clip(path);
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = shadow || shade(fill, 0.8);
      ctx.fillRect(offset, -4000, 4000, 8000);
      ctx.restore();
    },
    /** Subtle print grain over flat colour: the finishing touch of modern flat illustration. */
    grain: grainLayer,
    /**
     * Geometric flat character (feet at x, y; s = 1 ≈ 360px tall). Original design, no outlines.
     * pose: 'idle' | 'walk' | 'point' | 'cheer' | 'think'. facing: 1 right, -1 left.
     */
    character(ctx, { x = 540, y = 1500, s = 1, skin = '#F2C4A0', hair = '#22223B', shirt = '#FF6B4A', pants = '#2B2D42', shoes = '#22223B', pose = 'idle', t = 0, facing = 1, blinkOffset = 0, talk = 0 } = {}) {
      const walk = pose === 'walk' ? Math.sin(t * 8) : 0;
      const bob = pose === 'walk' ? Math.abs(Math.cos(t * 8)) * -8 : Math.sin(t * 2) * 3;
      ctx.save();
      ctx.translate(x, y + bob * s);
      ctx.scale(s * facing, s);
      const limb = (x0, y0, ang, len, color, w) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        const ex = x0 + Math.sin(ang) * len;
        const ey = y0 + Math.cos(ang) * len;
        ctx.lineTo(ex, ey);
        ctx.stroke();
        return [ex, ey];
      };
      const hipY = -128;
      const shY = -248;
      let armBack = -0.25 * walk + 0.12;
      let armFront = 0.25 * walk - 0.12;
      if (pose === 'point') armFront = Math.PI * 0.55;
      if (pose === 'cheer') {
        armBack = Math.PI * 0.85 + Math.sin(t * 9) * 0.15;
        armFront = Math.PI * 0.85 - Math.sin(t * 9) * 0.15;
      }
      if (pose === 'think') armFront = Math.PI * 0.82;
      // back limbs (slightly darker)
      limb(-6, shY + 12, -armBack, 112, shade(shirt, 0.82), 26);
      const fb = limb(-12, hipY, -0.42 * walk, 118, shade(pants, 0.85), 30);
      ctx.fillStyle = shoes;
      ctx.beginPath();
      ctx.ellipse(fb[0] + 10, fb[1] + 6, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      // torso
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.roundRect(-40, shY - 6, 80, hipY - shY + 30, 36);
      ctx.fill();
      ctx.fillStyle = shade(shirt, 0.86);
      ctx.beginPath();
      ctx.roundRect(4, shY - 6, 36, hipY - shY + 30, [0, 36, 36, 0]);
      ctx.fill();
      // front leg
      const ff = limb(12, hipY, 0.42 * walk, 118, pants, 30);
      ctx.fillStyle = shoes;
      ctx.beginPath();
      ctx.ellipse(ff[0] + 10, ff[1] + 6, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      // head
      const hy = shY - 62;
      ctx.fillStyle = skin;
      ctx.fillRect(-11, shY - 26, 22, 30);
      ctx.beginPath();
      ctx.arc(0, hy, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.arc(0, hy - 6, 56, Math.PI * 1.02, Math.PI * 2.02);
      ctx.quadraticCurveTo(30, hy - 30, -20, hy - 26);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-44, hy - 4, 16, 0, Math.PI * 2);
      ctx.fill();
      const open = cartoon.blink(t + blinkOffset, 3.6, 0.14);
      ctx.fillStyle = '#22223B';
      ctx.beginPath();
      ctx.ellipse(16, hy + 6, 6, 7 * Math.max(0.15, open), 0, 0, Math.PI * 2);
      ctx.ellipse(40, hy + 6, 6, 7 * Math.max(0.15, open), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#22223B';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (talk > 0.05) {
        ctx.fillStyle = '#7A2E3A';
        ctx.ellipse(30, hy + 30, 9, 4 + talk * 8, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.arc(30, hy + 22, 11, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
      }
      ctx.fillStyle = shade(skin, 0.9);
      ctx.beginPath();
      ctx.ellipse(-8, hy + 10, 9, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      // front arm on top
      const hand = limb(6, shY + 12, armFront, 112, shirt, 26);
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(hand[0], hand[1], 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    /** Flat cloud: one rounded base plus three bumps, in a single colour (optional flat underside). */
    cloud(ctx, { x = 540, y = 400, w = 260, color = '#FFFFFF', under = null } = {}) {
      const h = w * 0.3;
      const path = new Path2D();
      path.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
      path.arc(x - w * 0.18, y - h * 0.45, w * 0.2, 0, Math.PI * 2);
      path.arc(x + w * 0.12, y - h * 0.6, w * 0.25, 0, Math.PI * 2);
      path.arc(x + w * 0.33, y - h * 0.25, w * 0.14, 0, Math.PI * 2);
      ctx.save();
      ctx.fillStyle = color;
      ctx.fill(path);
      if (under) {
        ctx.clip(path);
        ctx.fillStyle = under;
        ctx.fillRect(x - w, y + h * 0.1, w * 2, h);
      }
      ctx.restore();
      return path;
    },
    /** Curved explainer arrow that draws on (progress) with a solid triangular head. */
    arrow(ctx, { from = [300, 900], to = [780, 900], bend = 0.25, progress = 1, color = '#22223B', width = 10, head = 30, dash = null } = {}) {
      if (progress <= 0) return;
      const mx = (from[0] + to[0]) / 2;
      const my = (from[1] + to[1]) / 2;
      const dx = to[0] - from[0];
      const dy = to[1] - from[1];
      const cx = mx - dy * bend;
      const cy = my + dx * bend;
      const at = (u) => [(1 - u) * (1 - u) * from[0] + 2 * (1 - u) * u * cx + u * u * to[0], (1 - u) * (1 - u) * from[1] + 2 * (1 - u) * u * cy + u * u * to[1]];
      const p = clamp(progress);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      const n = 40;
      for (let i = 0; i <= n; i++) {
        const [px, py] = at((i / n) * p * 0.97);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      const [tx, ty] = at(p);
      const [bx, by] = at(Math.max(0, p - 0.02));
      const a = Math.atan2(ty - by, tx - bx);
      ctx.beginPath();
      ctx.moveTo(tx + Math.cos(a) * head * 0.5, ty + Math.sin(a) * head * 0.5);
      ctx.lineTo(tx + Math.cos(a + 2.5) * head * 0.7, ty + Math.sin(a + 2.5) * head * 0.7);
      ctx.lineTo(tx + Math.cos(a - 2.5) * head * 0.7, ty + Math.sin(a - 2.5) * head * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },
    /** Emphasis burst: short rounded strokes radiating from a point ("ta-da!"). */
    burst(ctx, { x = 540, y = 900, r0 = 90, r1 = 140, count = 10, color = '#FFC93C', width = 10, progress = 1, rotate = 0 } = {}) {
      if (progress <= 0) return;
      const p = ease.outBack(clamp(progress));
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.globalAlpha = clamp((1.6 - progress) * 2);
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const a = rotate + (i / count) * Math.PI * 2;
        const a0 = r0 * p;
        const a1 = lerp(r0, r1, p);
        ctx.moveTo(x + Math.cos(a) * a0, y + Math.sin(a) * a0);
        ctx.lineTo(x + Math.cos(a) * a1, y + Math.sin(a) * a1);
      }
      ctx.stroke();
      ctx.restore();
    },
    /** Snappy flat-design pop scale (overshoot) for a shape appearing at `start`. */
    pop(t, start, dur = 0.45) {
      return seg(t, start, dur, ease.outBack);
    },
  };

  /* ---------- lowpoly: 90s low poly (faceted, fog, vertex snap) ---------- */
  function valueNoise2(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const h = (i, j) => hash1(i * 374761 + j * 668265, seed);
    return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
  }
  const LOWPOLY_RAMP = [
    [0.0, '#2F6FB0'],
    [0.2, '#E3C98A'],
    [0.3, '#7DBA4A'],
    [0.55, '#4E8C3A'],
    [0.75, '#8A7F74'],
    [0.9, '#F2F4F7'],
  ];
  const matteOf = (color) => ({ color, metal: 0, rough: 0.95, rim: 0.25 });
  const lowpoly = {
    /** Matte flat-shaded material (what every 90s low-poly surface should use). */
    mat: matteOf,
    /**
     * Faceted terrain centred on (x, y). color(h01, n) → css colour or material; default is a
     * water → sand → grass → rock → snow ramp. water: height (0..1) to flatten into a lake.
     * skirt (world units, 0 = none) adds soil walls under the edges: the floating diorama tile look.
     * lake: 'flat' paints the water level as blue facets; 'hole' leaves it open so an animated
     * lowpoly.water() sheet drawn BEFORE the terrain shows through (no z-fighting). m.waterZ = level.
     */
    terrain(m, { x = 0, y = 0, z = 0, size = 600, cells = 10, height = 80, seed = 4, jitter = 0.35, freq = 2.2, water = 0.18, color, skirt = 40, soil = '#6B4A3A', lake = 'flat' } = {}) {
      const step = size / cells;
      const rng = makeRng(seed);
      const h01 = (u, v) => {
        const h = 0.5 + 0.5 * (valueNoise2(u * freq, v * freq, seed) * 0.7 + valueNoise2(u * freq * 2.3, v * freq * 2.3, seed + 7) * 0.3);
        return water != null ? Math.max(h, water) : h;
      };
      // Ground height at any world (x, y) on this terrain: plant trees, rocks and props with it.
      m.waterZ = water != null ? z + water * height : null;
      m.heightAt = (wx, wy) => z + h01(clamp((wx - x + size / 2) / size), clamp((wy - y + size / 2) / size)) * height;
      const V = [];
      for (let j = 0; j <= cells; j++) {
        const row = [];
        for (let i = 0; i <= cells; i++) {
          const edge = i === 0 || j === 0 || i === cells || j === cells;
          const jx = edge ? 0 : (rng() - 0.5) * jitter * step;
          const jy = edge ? 0 : (rng() - 0.5) * jitter * step;
          const u = i / cells;
          const v = j / cells;
          const h = h01(u, v);
          row.push([x - size / 2 + i * step + jx, y - size / 2 + j * step + jy, z + h * height, h]);
        }
        V.push(row);
      }
      const pick = (h01) => {
        if (color) return color(h01);
        let c = LOWPOLY_RAMP[0][1];
        for (const [k, col] of LOWPOLY_RAMP) if (h01 >= k) c = col;
        return matteOf(c);
      };
      const tri = (a, b, c) => {
        const h = (a[3] + b[3] + c[3]) / 3;
        const flatWater = water != null && a[3] <= water && b[3] <= water && c[3] <= water;
        if (flatWater && lake === 'hole') return;
        const mm = flatWater ? matteOf(LOWPOLY_RAMP[0][1]) : pick(h);
        m.poly([a, b, c], typeof mm === 'string' ? matteOf(mm) : mm);
      };
      for (let j = 0; j < cells; j++) {
        for (let i = 0; i < cells; i++) {
          const a = V[j][i];
          const b = V[j][i + 1];
          const c = V[j + 1][i + 1];
          const d = V[j + 1][i];
          if ((i + j) % 2) {
            tri(a, b, c);
            tri(a, c, d);
          } else {
            tri(a, b, d);
            tri(b, c, d);
          }
        }
      }
      if (skirt > 0) {
        const zb = z - skirt;
        const wall = (p, q, k) => {
          let pts = [p, q, [q[0], q[1], zb], [p[0], p[1], zb]];
          // Wind every wall outward so the far walls get back-face culled (matters with lake: 'hole').
          const n = newellNormal(pts);
          if (n[0] * ((p[0] + q[0]) / 2 - x) + n[1] * ((p[1] + q[1]) / 2 - y) < 0) pts = pts.reverse();
          m.poly(pts, matteOf(shade(soil, k % 2 ? 0.92 : 1)));
        };
        for (let i = 0; i < cells; i++) {
          wall(V[0][i], V[0][i + 1], i);
          wall(V[cells][i], V[cells][i + 1], i);
          wall(V[i][0], V[i + 1][0], i);
          wall(V[i][cells], V[i + 1][cells], i);
        }
      }
      return m;
    },
    /** Low-poly pine / round tree: 5-sided cone tiers on a 4-sided trunk. */
    tree(m, { x = 0, y = 0, z = 0, h = 90, r = 28, tiers = 2, segs = 5, leaf = '#3F9E5A', trunk = '#7A4E2D', round = false } = {}) {
      const xf = xform({ x, y, z });
      m.lathe([[0, r * 0.18], [h * 0.3, r * 0.14]], { xf, mat: matteOf(trunk), segs: 4 });
      if (round) {
        m.lathe([[h * 0.28, 0.01], [h * 0.4, r], [h * 0.78, r * 0.9], [h, 0]], { xf, mat: matteOf(leaf), segs, phase: 0.3, capTop: false });
        return m;
      }
      for (let k = 0; k < tiers; k++) {
        const z0 = h * (0.25 + (k * 0.55) / tiers);
        const rr = r * (1 - k * 0.22);
        m.lathe([[z0, rr], [z0 + h * 0.5, 0]], { xf, mat: matteOf(shade(leaf, 1 + k * 0.06)), segs, phase: k * 0.6, capBottom: true });
      }
      return m;
    },
    /** Faceted boulder: a coarse lathe with its vertices pushed around. */
    rock(m, { x = 0, y = 0, z = 0, r = 30, seed = 2, color = '#8A8F98', segs = 6, rough = 0.28 } = {}) {
      const sub = mesh();
      sub.lathe([[0, r * 0.75], [r * 0.45, r], [r * 0.95, r * 0.6], [r * 1.2, 0]], { xf: xform({ x, y, z }), mat: matteOf(color), segs, phase: seed, capBottom: true });
      lowpoly.triangulate(sub);
      lowpoly.jitter(sub, r * rough, seed);
      return m.merge(sub);
    },
    /** Faceted puffy cloud (three jittered low domes). */
    cloud(m, { x = 0, y = 0, z = 200, r = 40, seed = 5, color = '#FFFFFF' } = {}) {
      const sub = mesh();
      [[-0.8, 0, 0.7], [0, 0.1, 1], [0.85, -0.05, 0.65]].forEach(([ox, oy, k], i) => {
        sub.lathe(profile.dome(r * k, r * k * 0.9, 0, 3), { xf: xform({ x: x + ox * r * 1.1, y: y + oy * r, z }), mat: matteOf(color), segs: 6, phase: i + seed, capBottom: true });
      });
      lowpoly.triangulate(sub);
      lowpoly.jitter(sub, r * 0.18, seed);
      return m.merge(sub);
    },
    /** Animated faceted water sheet (rebuild every frame with t): rolling triangle waves. */
    water(m, { x = 0, y = 0, z = 0, size = 600, cells = 10, t = 0, amp = 5, color = '#3C8DD9', alpha = 0.82 } = {}) {
      const step = size / cells;
      const V = [];
      for (let j = 0; j <= cells; j++) {
        const row = [];
        for (let i = 0; i <= cells; i++) {
          const wx = x - size / 2 + i * step;
          const wy = y - size / 2 + j * step;
          row.push([wx, wy, z + Math.sin(i * 1.3 + t * 2.2) * amp * 0.6 + Math.cos(j * 1.7 + t * 1.6) * amp * 0.4]);
        }
        V.push(row);
      }
      const mt = Object.assign(matteOf(color), { alpha, rough: 0.35, rim: 0.6 });
      for (let j = 0; j < cells; j++) {
        for (let i = 0; i < cells; i++) {
          m.poly([V[j][i], V[j][i + 1], V[j + 1][i + 1]], mt);
          m.poly([V[j][i], V[j + 1][i + 1], V[j + 1][i]], mt);
        }
      }
      return m;
    },
    /** Little low-poly house: box walls + gabled roof (ridge along x). */
    house(m, { x = 0, y = 0, z = 0, w = 70, d = 56, h = 44, roofH = 34, wall = '#F2E3C6', roof = '#C8553D', door = '#6B4A3A' } = {}) {
      m.box({ x, y, z, w, d, h, mat: matteOf(wall), center: true });
      const x0 = x - w / 2 - 4;
      const x1 = x + w / 2 + 4;
      const y0 = y - d / 2 - 5;
      const y1 = y + d / 2 + 5;
      const zt = z + h;
      const zr = zt + roofH;
      const R = matteOf(roof);
      m.poly([[x0, y0, zt], [x1, y0, zt], [x1, y, zr], [x0, y, zr]], R, { doubleSided: true });
      m.poly([[x0, y, zr], [x1, y, zr], [x1, y1, zt], [x0, y1, zt]], R, { doubleSided: true });
      m.poly([[x - w / 2, y - d / 2, zt], [x - w / 2, y, zr], [x - w / 2, y + d / 2, zt]], matteOf(wall), { doubleSided: true });
      m.poly([[x + w / 2, y - d / 2, zt], [x + w / 2, y + d / 2, zt], [x + w / 2, y, zr]], matteOf(wall), { doubleSided: true });
      m.poly([[x + w / 2 + 0.5, y - 8, z], [x + w / 2 + 0.5, y + 8, z], [x + w / 2 + 0.5, y + 8, z + 26], [x + w / 2 + 0.5, y - 8, z + 26]], matteOf(door), { bias: 1 });
      return m;
    },
    /** Split every face into triangles (keeps shared vertices, so jitter stays watertight). */
    triangulate(m) {
      const out = [];
      for (const f of m.faces) {
        if (f.line || f.pts.length <= 3) {
          out.push(f);
          continue;
        }
        for (let i = 1; i < f.pts.length - 1; i++) out.push(Object.assign({}, f, { pts: [f.pts[0], f.pts[i], f.pts[i + 1]] }));
      }
      m.faces.length = 0;
      for (const f of out) m.faces.push(f);
      return m;
    },
    /** Push each shared vertex by a stable random offset (organic facets: rocks, hills, clouds). */
    jitter(m, amount = 4, seed = 1) {
      const rng = makeRng(seed);
      const seen = new Set();
      for (const f of m.faces) {
        for (const p of f.pts) {
          if (seen.has(p)) continue;
          seen.add(p);
          p[0] += (rng() - 0.5) * amount;
          p[1] += (rng() - 0.5) * amount;
          p[2] += (rng() - 0.5) * amount * 0.7;
        }
      }
      return m;
    },
  };

  window.GerakStudio = {
    clamp,
    lerp,
    invLerp,
    ease,
    seg,
    windowEnv,
    makeRng,
    drawPath,
    scrollStrip,
    buildCaptionCues,
    noise,
    fbm,
    motion,
    speedLines,
    starfield,
    iso,
    gfx,
    chart,
    cartoon,
    wool,
    pixel,
    print,
    comic,
    ink,
    soft,
    flat,
    lowpoly,
    init,
    scene,
    initScenes,
  };
})();
