/*
 * Golden example — flat-cartoon — "The Water Cycle" (1080×1920, loops every 6 s).
 * Copy the STRUCTURE (palette discipline, layers, long shadows, snappy motion), never the topic.
 *
 * Layers (back → front):
 *   0 flat sky + sun with turning ray wheel     1 far mountains (two-tone, snow caps) + clouds
 *   2 rain cloud + rain streaks                  3 sea with wave band + evaporation arrows
 *   4 shore + presenter character (pointing)     5 tags, title, grain
 * Palette: flat.palettes.ocean + white only. Fonts: Poppins 800 + Inter 700.
 */
(window.GERAK_EXAMPLES = window.GERAK_EXAMPLES || {})['flat-cartoon'] = function flatWaterCycle(ctx, t, G = window.GerakStudio) {
  const { flat, seg, ease, clamp } = G;
  const P = flat.palettes.ocean; // bg #D8F3FF ink #0F2D4A primary #1E88E5 secondary #FF7A59 accent #FFD23F soft #A7E0F5
  const W = 1080;

  function tag(text, x, y, { bg = P.ink, fg = '#FFFFFF', size = 38, progress = 1, rot = 0 } = {}) {
    if (progress <= 0) return;
    ctx.save();
    ctx.font = `700 ${size}px "Inter"`;
    const w = ctx.measureText(text).width + size * 1.1;
    const h = size * 1.7;
    const p = ease.outBack(clamp(progress));
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(p, p);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 14);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 2);
    ctx.restore();
  }

  // 0 — sky and sun with a slowly turning ray wheel
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, 1920);
  const sx = 800;
  const sy = 560;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(t * 0.15);
  ctx.fillStyle = 'rgba(255,210,63,0.16)';
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 340, (i / 12) * Math.PI * 2, ((i + 0.5) / 12) * Math.PI * 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const sun = new Path2D();
  sun.arc(sx, sy, 120 * (0.9 + 0.1 * ease.outBack(seg(t, 0, 0.6))), 0, Math.PI * 2);
  flat.twoTone(ctx, sun, { fill: P.accent, shadow: '#F5B700', cx: sx, cy: sy, angle: 0.8 });

  // 1 — far mountains with snow caps, two-tone faces
  const mountain = (x, base, w, h, fill) => {
    const m = new Path2D();
    m.moveTo(x - w / 2, base);
    m.lineTo(x, base - h);
    m.lineTo(x + w / 2, base);
    m.closePath();
    flat.twoTone(ctx, m, { fill, cx: x, cy: base - h, angle: -Math.PI / 2 + 0.25 });
    const cap = new Path2D();
    cap.moveTo(x - w * 0.12, base - h * 0.76);
    cap.lineTo(x, base - h);
    cap.lineTo(x + w * 0.12, base - h * 0.76);
    cap.lineTo(x + w * 0.05, base - h * 0.8);
    cap.lineTo(x - 0.02 * w, base - h * 0.72);
    cap.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill(cap);
  };
  mountain(250, 1150, 640, 520, '#5C7CB8');
  mountain(620, 1150, 520, 380, '#4A6AA6');
  flat.cloud(ctx, { x: 120 + ((t * 30) % 1300) - 100, y: 760, w: 220, color: '#FFFFFF' });
  flat.cloud(ctx, { x: 960 - ((t * 22) % 1300) + 200, y: 860, w: 160, color: '#FFFFFF' });

  // 2 — rain cloud over the mountain with rain streaks
  const rx = 300 + Math.sin(t * 0.8) * 14;
  ctx.save();
  ctx.strokeStyle = P.primary;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const ph = (t * 1.6 + i * 0.31) % 1;
    const x0 = rx - 110 + i * 24;
    const y0 = 650 + ph * 300;
    ctx.globalAlpha = 1 - ph;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 - 10, y0 + 34);
    ctx.stroke();
  }
  ctx.restore();
  flat.cloud(ctx, { x: rx, y: 600, w: 330, color: '#8FA9C8', under: '#7591B3' });

  // 3 — sea with a wave band and evaporation arrows
  ctx.fillStyle = P.primary;
  ctx.fillRect(0, 1150, W, 770);
  ctx.fillStyle = '#1873C9';
  ctx.beginPath();
  ctx.moveTo(0, 1150);
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 1150 + Math.sin(x * 0.02 + t * 2.4) * 12 + 24);
  ctx.lineTo(W, 1920);
  ctx.lineTo(0, 1920);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 6; i++) {
    const wx = ((i * 190 + t * 60) % 1200) - 60;
    ctx.beginPath();
    ctx.roundRect(wx, 1260 + (i % 3) * 70, 90, 12, 6);
    ctx.fill();
  }
  // depth bands, fish and bubbles keep the lower sea alive
  ctx.fillStyle = '#1565B5';
  ctx.fillRect(0, 1560, W, 360);
  ctx.fillStyle = '#115A9F';
  ctx.fillRect(0, 1760, W, 160);
  [[0.0, 1640, 1], [0.45, 1720, -1], [0.7, 1600, 1]].forEach(([off, fy, dir]) => {
    const fx = ((((t * 70 + off * 1400) % 1400) + 1400) % 1400) - 160;
    const x = dir > 0 ? fx : 1080 - fx;
    ctx.save();
    ctx.translate(x, fy + Math.sin(t * 3 + off * 9) * 8);
    ctx.scale(dir, 1);
    ctx.fillStyle = P.secondary;
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 22, 0, 0, Math.PI * 2);
    ctx.moveTo(-36, 0);
    ctx.lineTo(-70, -22);
    ctx.lineTo(-70, 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(22, -5, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 8; i++) {
    const ph = (t * 0.5 + i * 0.13) % 1;
    ctx.beginPath();
    ctx.arc(640 + i * 50 + Math.sin(ph * 9 + i) * 10, 1880 - ph * 560, 6 + (i % 3) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  [[700, 0.2], [820, 0.35], [940, 0.5]].forEach(([x, d]) => {
    const p = seg(t, 0.8 + d, 0.9, ease.inOutCubic);
    flat.arrow(ctx, { from: [x, 1230], to: [x - 120, 760], bend: 0.18, progress: p, color: '#FFFFFF', width: 9, head: 28, dash: [2, 22] });
  });

  // 4 — shore and presenter
  const shore = new Path2D();
  shore.moveTo(0, 1420);
  shore.quadraticCurveTo(260, 1360, 520, 1440);
  shore.lineTo(520, 1920);
  shore.lineTo(0, 1920);
  shore.closePath();
  flat.longShadow(ctx, shore, { angle: Math.PI * 0.2, length: 60, color: 'rgba(15,45,74,0.18)' });
  ctx.fillStyle = '#F4D29C';
  ctx.fill(shore);
  ctx.fillStyle = '#E8BE7C';
  ctx.fillRect(0, 1600, 520, 320);
  const enter = ease.outExpo(seg(t, 0.2, 0.7));
  flat.character(ctx, { x: -120 + enter * 330, y: 1475, s: 0.95, pose: t < 0.9 ? 'walk' : 'point', t, shirt: P.secondary, pants: P.ink, hair: '#3B2A20' });

  // 5 — tags, title, grain
  ctx.save();
  ctx.fillStyle = P.ink;
  ctx.font = '800 96px "Poppins"';
  ctx.textAlign = 'center';
  ctx.globalAlpha = seg(t, 0, 0.3);
  ctx.fillText('Where Does', 540, 190 - (1 - ease.outExpo(seg(t, 0, 0.6))) * 60);
  ctx.fillStyle = P.secondary;
  ctx.fillText('Rain Come From?', 540, 300 - (1 - ease.outExpo(seg(t, 0.1, 0.6))) * 60);
  ctx.restore();
  flat.burst(ctx, { x: 820, y: 1080, r0: 150, r1: 200, count: 12, color: P.accent, width: 8, progress: seg(t, 1.3, 0.6) });
  tag('EVAPORATION', 820, 1080, { bg: P.ink, progress: seg(t, 1.3, 0.4), rot: -0.04 });
  tag('RAIN', 300, 520, { bg: P.secondary, progress: seg(t, 1.5, 0.4), rot: 0.04 });
  flat.grain(ctx, { opacity: 0.06 });
};
