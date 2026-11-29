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
   * 2-Tone Active-Word Kinetic Captions (MotionFormat style).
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
  function init(config) {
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
    init,
  };
})();
