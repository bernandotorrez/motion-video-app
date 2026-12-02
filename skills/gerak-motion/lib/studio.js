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
       * opts: { alpha, outline (css colour), innerLight: { color, strength } for glowing cavities }.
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
        const P = cam.project;
        const z = cam.zoom;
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
            ctx.strokeStyle = cssOf(shadeNormal(it.n, m));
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
          const css = cssOf(col);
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
    init,
  };
})();
