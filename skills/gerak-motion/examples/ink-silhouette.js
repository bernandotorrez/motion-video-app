/*
 * Golden example — ink-silhouette — "Where Rain Begins" (1080×1920, loops slowly).
 * Copy the STRUCTURE (glowing sky, 4 depth planes with mist between, readable silhouettes,
 * water reflection, slow parallax), never the topic.
 *
 * Planes (back → front): sky wash + sun + god rays → rain clouds with rain veils → far ridge →
 *   mist → mid ridge → mist → near forest ridge → lake with reflection → reeds + heron + birds.
 * Fonts: Cormorant Garamond 700 italic (title) + Inter 600 uppercase (kicker).
 */
(window.GERAK_EXAMPLES = window.GERAK_EXAMPLES || {})['ink-silhouette'] = function inkWaterCycle(ctx, t, G = window.GerakStudio) {
  const { ink, seg, ease } = G;
  const DARK = '#140A0C';

  ink.wash(ctx, { top: '#3D2B56', bottom: '#F4A261', sun: { x: 620, y: 1080 + t * 3, r: 150, color: '#FFE8C2', glow: 0.5 } });
  ink.rays(ctx, { x: 620, y: 1080, count: 11, spread: 2.2, angle: -Math.PI / 2, length: 1300, alpha: 0.14, t });

  // rain clouds with rain veils (soft, translucent streaks)
  ctx.save();
  ctx.fillStyle = 'rgba(40,24,48,0.85)';
  const cloud = (x, y, s) => {
    ctx.beginPath();
    ctx.ellipse(x, y, 260 * s, 60 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 120 * s, y - 40 * s, 120 * s, 70 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 90 * s, y - 60 * s, 150 * s, 90 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  cloud(260 + t * 12, 560, 1);
  cloud(900 + t * 8, 430, 0.7);
  ctx.strokeStyle = 'rgba(40,24,48,0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 40; i++) {
    const x = 60 + t * 12 + i * 11;
    const ph = (t * 0.9 + i * 0.07) % 1;
    ctx.beginPath();
    ctx.moveTo(x, 600 + ph * 40);
    ctx.lineTo(x - 40, 1000 + ph * 60);
    ctx.stroke();
  }
  ctx.restore();

  // depth planes with mist between them
  ink.ridge(ctx, { y: 1150, amp: 300, freq: 0.0022, seed: 2, color: '#B5626E', offset: t * 6 });
  ink.mist(ctx, { y: 1130, h: 240, color: '#F6C99A', alpha: 0.55 });
  ink.ridge(ctx, { y: 1260, amp: 230, freq: 0.0032, seed: 5, color: '#6E3A4E', offset: t * 16 });
  ink.mist(ctx, { y: 1250, h: 200, color: '#E9A27E', alpha: 0.45 });
  ink.ridge(ctx, { y: 1380, amp: 160, freq: 0.0048, seed: 9, color: '#2B1420', offset: t * 34, trees: 10, treeH: 130 });

  // lake: reflected sky + sun streaks
  const lake = ctx.createLinearGradient(0, 1360, 0, 1920);
  lake.addColorStop(0, '#E99A6E');
  lake.addColorStop(0.5, '#6E3A4E');
  lake.addColorStop(1, '#2B1420');
  ctx.fillStyle = lake;
  ctx.fillRect(0, 1360, 1080, 560);
  ink.ripples(ctx, { x: 620, y: 1380, w: 380, h: 300, t, color: '#FFE8C2', count: 20, alpha: 0.8 });

  // near bank, reeds, heron
  ctx.fillStyle = DARK;
  ctx.beginPath();
  ctx.moveTo(0, 1560);
  ctx.quadraticCurveTo(280, 1520, 460, 1600);
  ctx.quadraticCurveTo(620, 1680, 1080, 1650);
  ctx.lineTo(1080, 1920);
  ctx.lineTo(0, 1920);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 16; i++) {
    const x = 30 + i * 26 + (i % 3) * 7;
    const h = 120 + ((i * 37) % 90);
    const sway = Math.sin(t * 1.4 + i * 0.6) * 10;
    ink.stroke(ctx, [[x, 1590], [x + sway * 0.4, 1590 - h * 0.5], [x + sway, 1590 - h]], { width: 7, color: DARK, taper: [0, 0.6] });
  }
  // heron: body, S-neck, beak, legs (pose reads in pure black)
  const hx = 780;
  const hy = 1560;
  const peck = ease.inOutCubic(Math.max(0, Math.sin(t * 0.7)));
  ctx.fillStyle = DARK;
  ctx.beginPath();
  ctx.ellipse(hx, hy - 170, 80, 42, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx - 70, hy - 150);
  ctx.lineTo(hx - 150, hy - 120);
  ctx.lineTo(hx - 60, hy - 175);
  ctx.fill();
  ink.stroke(ctx, [[hx + 55, hy - 190], [hx + 90, hy - 250], [hx + 60, hy - 300], [hx + 85 + peck * 20, hy - 345 + peck * 30]], { width: 22, color: DARK, taper: [0, 0.2] });
  ctx.beginPath();
  ctx.ellipse(hx + 90 + peck * 20, hy - 350 + peck * 30, 22, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ink.stroke(ctx, [[hx + 105 + peck * 20, hy - 352 + peck * 30], [hx + 190 + peck * 24, hy - 340 + peck * 48]], { width: 9, color: DARK, taper: [0, 0.9], smooth: false });
  ink.stroke(ctx, [[hx - 10, hy - 140], [hx - 14, hy - 60], [hx - 20, hy + 10]], { width: 7, color: DARK, taper: [0, 0], smooth: false });
  ink.stroke(ctx, [[hx + 20, hy - 140], [hx + 28, hy - 60], [hx + 34, hy + 10]], { width: 7, color: DARK, taper: [0, 0], smooth: false });

  // birds crossing the sky
  for (let i = 0; i < 6; i++) {
    const bx = 120 + i * 70 + t * 30 + (i % 2) * 20;
    const by = 820 + Math.sin(i * 1.7) * 50 - i * 12;
    const flap = Math.sin(t * 8 + i) * 14;
    ink.stroke(ctx, [[bx - 28, by - flap], [bx, by + 6], [bx + 28, by - flap]], { width: 6, color: '#2B1420', taper: [0.4, 0.4] });
  }

  // type in the sky
  ctx.save();
  ctx.textAlign = 'center';
  ctx.globalAlpha = seg(t, 0.2, 1.0);
  ctx.font = '600 30px "Inter"';
  ctx.fillStyle = '#F6C99A';
  ctx.fillText('T H E   W A T E R   C Y C L E', 540, 200);
  ctx.font = 'italic 700 118px "Cormorant Garamond"';
  ctx.fillStyle = '#FFE8C2';
  ctx.fillText('Where Rain', 540, 330 - (1 - ease.outCubic(seg(t, 0.2, 1.2))) * 30);
  ctx.fillText('Begins', 540, 450 - (1 - ease.outCubic(seg(t, 0.4, 1.2))) * 30);
  ctx.restore();
};
