/*
 * Golden example — line-art — "The Water Cycle" (1080×1920, 0 → 3.6 s draws the page, then it idles).
 * Copy the STRUCTURE (artist drawing order, line weights, offset colour pass, hand notes), never the topic.
 *
 * Drawing order: horizon & mountains → sea waves → sun → cloud → rain → arrows → offset colour
 * pass (ink.colorFill) → hatching → handwritten notes. One accent colour only (#E4572E).
 * Fonts: Kalam 700 (title, notes) + Inter 600 (small labels).
 */
(window.GERAK_EXAMPLES = window.GERAK_EXAMPLES || {})['line-art'] = function lineWaterCycle(ctx, t, G = window.GerakStudio) {
  const { ink, gfx, seg, ease } = G;
  const INK = '#14110F';
  const ACCENT = '#E4572E';
  const D = (start, dur) => seg(t, start, dur, ease.inOutCubic);
  const line = (pts, start, dur, o = {}) => ink.stroke(ctx, pts, Object.assign({ width: 9, color: INK, progress: D(start, dur), wobble: 1.2, t, seed: start * 10 }, o));

  ctx.fillStyle = '#FBF7EE';
  ctx.fillRect(0, 0, 1080, 1920);
  gfx.drawParchmentGrain(ctx, { opacity: 0.07, tint: '#8B7355', fibers: 160 });

  // paths (shared by the line pass and the colour pass)
  const mountainPts = [[60, 1230], [230, 930], [330, 1040], [470, 820], [640, 1230]];
  const seaPath = new Path2D();
  seaPath.rect(560, 1190, 470, 240);
  const sunPath = new Path2D();
  sunPath.arc(840, 470, 95, 0, Math.PI * 2);
  const cloudPath = new Path2D();
  cloudPath.moveTo(230, 640);
  cloudPath.bezierCurveTo(170, 640, 170, 560, 235, 555);
  cloudPath.bezierCurveTo(245, 480, 350, 470, 380, 530);
  cloudPath.bezierCurveTo(430, 490, 520, 520, 505, 590);
  cloudPath.bezierCurveTo(560, 600, 550, 645, 500, 645);
  cloudPath.closePath();
  const mountainPath = new Path2D();
  mountainPts.forEach(([x, y], i) => (i ? mountainPath.lineTo(x, y) : mountainPath.moveTo(x, y)));
  mountainPath.closePath();

  // 1 — offset colour pass sits UNDER the ink (wiped on after the lines)
  ink.colorFill(ctx, seaPath, { color: '#9CD3F0', dx: 12, dy: 10, progress: D(2.2, 0.8), bounds: [560, 1190, 470, 240] });
  ink.colorFill(ctx, sunPath, { color: '#FFD166', dx: 10, dy: 8, progress: D(2.4, 0.6), bounds: [745, 375, 190, 190] });
  ink.colorFill(ctx, cloudPath, { color: '#C9DDF2', dx: 10, dy: 10, progress: D(2.5, 0.7), bounds: [170, 470, 390, 180] });
  ink.colorFill(ctx, mountainPath, { color: '#B8D8B0', dx: 12, dy: 10, progress: D(2.6, 0.8), bounds: [60, 820, 580, 410] });

  // 2 — ink lines in artist order
  line([[40, 1230], [1040, 1230]], 0, 0.5, { width: 7, smooth: false, taper: [0.05, 0.05] });
  line(mountainPts, 0.2, 1.0, { width: 11, smooth: false, taper: [0.1, 0.1] });
  line([[430, 890], [470, 820], [505, 880], [480, 870], [455, 895]], 0.9, 0.5, { width: 6 });
  for (let i = 0; i < 4; i++) {
    const y = 1270 + i * 40;
    const pts = [];
    for (let x = 590 + (i % 2) * 30; x <= 1000; x += 18) pts.push([x, y + Math.sin(x * 0.07 + i) * 9]);
    line(pts, 0.6 + i * 0.12, 0.7, { width: 5 });
  }
  const sunPts = [];
  for (let i = 0; i <= 14; i++) sunPts.push([840 + Math.cos(-Math.PI / 2 + (i / 14) * Math.PI * 2) * 95, 470 + Math.sin(-Math.PI / 2 + (i / 14) * Math.PI * 2) * 95]);
  line(sunPts, 1.1, 0.6, { width: 9, taper: [0.02, 0.02] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.sin(t * 1.5) * 0.04;
    line([[840 + Math.cos(a) * 125, 470 + Math.sin(a) * 125], [840 + Math.cos(a) * 170, 470 + Math.sin(a) * 170]], 1.5 + i * 0.04, 0.3, { width: 7, smooth: false, color: ACCENT });
  }
  line([[230, 640], [180, 610], [200, 560], [240, 553], [270, 495], [350, 490], [380, 530], [440, 505], [505, 560], [545, 610], [500, 645], [230, 640]], 1.4, 0.9, { width: 10, taper: [0.03, 0.03] });
  for (let i = 0; i < 7; i++) {
    const ph = (t * 1.2 + i * 0.29) % 1;
    const x = 240 + i * 42;
    const y = 680 + ph * 260;
    ink.stroke(ctx, [[x, y], [x - 10, y + 40]], { width: 6, color: INK, smooth: false, alpha: D(2.0, 0.4) * (1 - ph), taper: [0.3, 0.3] });
  }

  // ground water & a tree on the near bank (fills the lower page, closes the loop)
  line([[60, 1330], [300, 1318], [540, 1336]], 1.0, 0.6, { width: 5 });
  line([[120, 1420], [380, 1440], [640, 1420], [900, 1440]], 2.4, 1.0, { width: 7, color: ACCENT, wobble: 0.6 });
  line([[880, 1418], [910, 1440], [878, 1462]], 3.3, 0.2, { width: 7, color: ACCENT, smooth: false });

  // 3 — arrows that explain the loop (accent colour)
  line([[860, 1170], [930, 900], [880, 680]], 2.0, 0.7, { width: 8, color: ACCENT });
  line([[850, 700], [880, 668], [905, 712]], 2.6, 0.2, { width: 8, color: ACCENT, smooth: false });
  line([[690, 470], [600, 430], [560, 520]], 2.2, 0.6, { width: 8, color: ACCENT });
  line([[530, 495], [558, 530], [585, 492]], 2.7, 0.2, { width: 8, color: ACCENT, smooth: false });

  // 4 — hatching for shade on the mountain's dark side
  const shadeSide = new Path2D();
  shadeSide.moveTo(470, 820);
  shadeSide.lineTo(640, 1230);
  shadeSide.lineTo(500, 1230);
  shadeSide.closePath();
  ink.hatch(ctx, { x: 470, y: 820, w: 170, h: 410, clip: shadeSide, gap: 15, width: 2.5, angle: -0.9, progress: D(2.9, 0.6), t });

  // 5 — handwritten notes
  const note = (text, x, y, start, { size = 46, color = INK, rot = 0, font = 'Kalam', weight = 700 } = {}) => {
    const p = seg(t, start, 0.35);
    if (p <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = p;
    ctx.font = `${weight} ${size}px "${font}"`;
    ctx.fillStyle = color;
    ctx.fillText(text, 0, (1 - p) * 10);
    ctx.restore();
  };
  ctx.save();
  ctx.font = '700 112px "Kalam"';
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.globalAlpha = seg(t, 0, 0.5);
  ctx.fillText('The Water Cycle', 540, 230);
  ctx.restore();
  line([[300, 262], [520, 272], [780, 258]], 0.3, 0.6, { width: 7, color: ACCENT });
  note('evaporation', 905, 1000, 2.8, { rot: -1.35, size: 40 });
  note('condensation', 570, 410, 3.0, { rot: -0.12, size: 40 });
  note('rain', 120, 790, 3.1, { color: ACCENT, size: 48, rot: -0.08 });
  note('SEA', 760, 1395, 3.2, { size: 30, font: 'Inter', weight: 600 });
  note('ground water flows back', 220, 1500, 3.3, { size: 40, rot: 0.02 });
};
