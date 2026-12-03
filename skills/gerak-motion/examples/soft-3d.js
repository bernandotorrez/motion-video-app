/*
 * Golden example — soft-3d — "The Water Cycle" (1080×1920, loops every 6 s).
 * Copy the STRUCTURE (layers, light rig, motion, text treatment), never the topic.
 *
 * Layers (back → front):
 *   0 studio sweep + sun glow      1 blurred far clouds (depth of field)
 *   2 hero cloud raining           3 island platform + pool + hero droplet character
 *   4 labels on soft pills         5 blurred foreground droplets + bokeh + grain
 * Fonts: Outfit 800 (titles) + Manrope 700 (pills).
 */
(window.GERAK_EXAMPLES = window.GERAK_EXAMPLES || {})['soft-3d'] = function softWaterCycle(ctx, t, G = window.GerakStudio) {
  const { soft, seg, ease, clamp } = G;
  const LIGHT = [-0.55, -0.7];
  const INK = '#2B2150';

  function pill(text, x, y, { color = '#FFFFFF', size = 40, ink = INK, progress = 1, font = 'Manrope', weight = 700 } = {}) {
    if (progress <= 0) return;
    ctx.save();
    ctx.font = `${weight} ${size}px "${font}"`;
    const w = ctx.measureText(text).width + size * 1.4;
    const h = size * 1.9;
    const p = ease.outBack(clamp(progress));
    ctx.translate(x, y);
    ctx.scale(p, p);
    soft.shadow(ctx, { x: 0, y: h * 0.62, rx: w * 0.45, ry: h * 0.16, alpha: 0.18, blur: 10 });
    soft.roundBox(ctx, { x: -w / 2, y: -h / 2, w, h, r: h / 2, color, depth: 8, gloss: 0.5 });
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 2);
    ctx.restore();
  }

  // 0 — studio sweep (sky pastel into mint floor) + warm sun glow
  soft.backdrop(ctx, { top: '#CFE8FF', bottom: '#E9F6FF', floor: '#D7F5EA', floorY: 1340, pool: 'rgba(255,255,255,0.7)' });
  const sunY = 470 + Math.sin(t * 0.6) * 10;
  const glow = ctx.createRadialGradient(830, sunY, 40, 830, sunY, 420);
  glow.addColorStop(0, 'rgba(255,214,130,0.55)');
  glow.addColorStop(1, 'rgba(255,214,130,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 1100);
  soft.sphere(ctx, { x: 830, y: sunY, r: 110, color: '#FFC24B', light: LIGHT, bounce: '#FF8A5B', gloss: 0.6 });

  // 1 — far clouds, out of focus, drifting slowly
  soft.blur(ctx, 7, () => {
    soft.cloud(ctx, { x: 180 + ((t * 14) % 1400) - 200, y: 700, s: 0.55, color: '#F4F8FF' });
    soft.cloud(ctx, { x: 980 - ((t * 9) % 1400) + 300, y: 820, s: 0.42, color: '#F4F8FF' });
  });

  // 2 — hero cloud with rain (rain drops are tiny soft spheres falling on a loop)
  const cx = 330 + Math.sin(t * 0.9) * 18;
  const cy = 610;
  for (let i = 0; i < 9; i++) {
    const ph = (t * 1.3 + i * 0.37) % 1;
    const dx = cx - 120 + (i % 5) * 60 + (i > 4 ? 30 : 0);
    soft.sphere(ctx, { x: dx, y: cy + 90 + ph * 520, r: 11, color: '#60A5FA', light: LIGHT, sy: 1.35, gloss: 0.7, bounceStrength: 0.2, ao: 0 });
  }
  soft.cloud(ctx, { x: cx, y: cy, s: 0.95, color: '#FFFFFF', bounce: '#BFD7FF' });
  // the cloud's sleepy face
  const blink = G.cartoon.blink(t + 1.1, 3.8, 0.18);
  ctx.fillStyle = INK;
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + sgn * 42, cy - 4, 10, 12 * Math.max(0.15, blink), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy + 22, 16, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  // 3 — island platform, water pool, hero droplet bouncing up (evaporation)
  soft.shadow(ctx, { x: 540, y: 1500, rx: 470, ry: 70, alpha: 0.22, blur: 22 });
  soft.roundBox(ctx, { x: 90, y: 1300, w: 900, h: 190, r: 95, color: '#86EFAC', depth: 56, gloss: 0.4 });
  soft.cylinder(ctx, { x: 720, y: 1350, r: 175, h: 20, tilt: 0.24, color: '#7DD3FC', gloss: 0.5 });
  const ripple = (t * 0.9) % 1;
  ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - ripple)})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(720, 1350, 40 + ripple * 120, (40 + ripple * 120) * 0.24, 0, 0, Math.PI * 2);
  ctx.stroke();
  // little clay trees
  [[220, 1300, 1.15], [350, 1290, 0.85], [150, 1330, 0.6]].forEach(([tx, ty, k]) => {
    soft.cylinder(ctx, { x: tx, y: ty - 60 * k, r: 10 * k, h: 60 * k, color: '#B7791F', gloss: 0.2 });
    soft.sphere(ctx, { x: tx, y: ty - 100 * k, r: 58 * k, color: '#34D399', light: LIGHT, gloss: 0.35, bounce: '#D9F99D' });
  });

  const hop = Math.abs(Math.sin(t * 2.2));
  const dropY = 1185 - hop * 170;
  soft.shadow(ctx, { x: 560, y: 1322, rx: 110 - hop * 40, ry: 20, alpha: 0.3 - hop * 0.12, blur: 10 });
  // droplet tip (same shading as the body so it reads as one shape)
  ctx.save();
  const tipG = ctx.createLinearGradient(480, 0, 640, 0);
  tipG.addColorStop(0, '#9DDCFF');
  tipG.addColorStop(1, '#3FA7E8');
  ctx.fillStyle = tipG;
  ctx.beginPath();
  ctx.moveTo(560, dropY - 215);
  ctx.quadraticCurveTo(610, dropY - 135, 645, dropY - 70);
  ctx.lineTo(475, dropY - 70);
  ctx.quadraticCurveTo(510, dropY - 135, 560, dropY - 215);
  ctx.fill();
  ctx.restore();
  soft.character(ctx, { x: 560, y: dropY, r: 128, color: '#5BB8F5', t, mood: hop > 0.8 ? 'wow' : 'happy', look: [-0.6, -0.8], cheeks: '#F9A8D4', ink: INK, light: LIGHT, wave: seg(t, 1.2, 0.4) });

  // up-arrow trail of tiny vapour puffs
  for (let i = 0; i < 5; i++) {
    const ph = (t * 0.7 + i / 5) % 1;
    soft.sphere(ctx, { x: 780 + Math.sin(ph * 6 + i) * 20, y: 1280 - ph * 480, r: 14 * (1 - ph * 0.6), color: '#FFFFFF', light: LIGHT, gloss: 0.2, ao: 0, bounceStrength: 0.2 });
  }

  // 4 — labels on soft pills
  ctx.save();
  ctx.font = '800 104px "Outfit"';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  const ty = 250 + (1 - ease.outCubic(seg(t, 0, 0.6))) * 40;
  ctx.globalAlpha = seg(t, 0, 0.4);
  ctx.fillText('The Water Cycle', 540, ty);
  ctx.restore();
  pill('1 · Evaporation', 800, 760, { color: '#FFF1C7', progress: seg(t, 0.6, 0.5) });
  pill('2 · Rain', 190, 1010, { color: '#DCEBFF', progress: seg(t, 0.9, 0.5), size: 36 });

  // 5 — foreground: out-of-focus droplets, bokeh and grain
  soft.blur(ctx, 10, () => {
    soft.sphere(ctx, { x: 110, y: 1640 + Math.sin(t * 1.4) * 14, r: 60, color: '#93C5FD', light: LIGHT, gloss: 0.6 });
    soft.sphere(ctx, { x: 990, y: 1520 + Math.cos(t * 1.1) * 16, r: 44, color: '#C4B5FD', light: LIGHT, gloss: 0.6 });
  });
  soft.particles(ctx, { t, count: 16, colors: ['#FFFFFF', '#BAE6FD', '#FDE68A'], alpha: 0.5 });
  soft.grain(ctx, { opacity: 0.05, t, animate: true });
};
