/*
 * Golden example — halftone-print — "The Water Cycle" as a 3-ink risograph poster (1080×1920, loops).
 * Copy the STRUCTURE (paint big soft shapes in colour → re-print as dots → crisp type on top), never the topic.
 *
 * Source layers painted in full colour into print.source():
 *   0 sky gradient   1 sun with soft glow   2 cloud bank   3 three ridge layers   4 sea   5 giant droplet hero
 * Then print.halftone(mode 'riso', 3 inks) + grain, then crisp multiplied type and a hairline frame.
 * Fonts: Anton (headline) + Space Mono 700 (meta labels).
 */
(window.GERAK_EXAMPLES = window.GERAK_EXAMPLES || {})['halftone-print'] = function halftoneWaterCycle(ctx, t, G = window.GerakStudio) {
  const { print, seg, ease } = G;
  const INKS = print.risoInks.pinkBlue; // fluorescent pink + medium blue: two drums, classic riso
  const BLUE = INKS[1];
  const PINK = INKS[0];
  const PAPER = '#F4EEDF';

  // ---- paint the scene in full colour (big shapes + smooth gradients print best)
  const src = print.source(ctx, { scale: 3 });
  const c = src.ctx;
  // top of the sheet stays bare paper for the headline; the art lives in an arched window below it
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, 1080, 1920);
  c.save();
  c.beginPath();
  c.moveTo(90, 1840);
  c.lineTo(90, 1080);
  c.arc(540, 1080, 450, Math.PI, 0);
  c.lineTo(990, 1840);
  c.closePath();
  c.clip();
  const sky = c.createLinearGradient(0, 630, 0, 1400);
  sky.addColorStop(0, '#B4D3F2');
  sky.addColorStop(0.6, '#FBD3E5');
  sky.addColorStop(1, '#FFF1F6');
  c.fillStyle = sky;
  c.fillRect(0, 600, 1080, 1320);

  const sunY = 860 + Math.sin(t * 0.5) * 14;
  const sg = c.createRadialGradient(770, sunY, 30, 770, sunY, 300);
  sg.addColorStop(0, '#FFFFFF');
  sg.addColorStop(0.4, '#FF9CCB');
  sg.addColorStop(1, 'rgba(255,160,200,0)');
  c.fillStyle = sg;
  c.beginPath();
  c.arc(770, sunY, 300, 0, Math.PI * 2);
  c.fill();

  const puff = (x, y, s, col) => {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, 190 * s, 70 * s, 0, 0, Math.PI * 2);
    c.ellipse(x - 90 * s, y - 40 * s, 90 * s, 70 * s, 0, 0, Math.PI * 2);
    c.ellipse(x + 70 * s, y - 60 * s, 110 * s, 90 * s, 0, 0, Math.PI * 2);
    c.fill();
  };
  puff(290 + Math.sin(t * 0.4) * 30, 840, 0.8, '#FFFFFF');

  const ridge = (y, amp, f, seed, col, off) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, 1920);
    for (let x = 0; x <= 1080; x += 12) c.lineTo(x, y - amp * (0.5 + 0.5 * G.fbm((x + off) * f, seed, 3)));
    c.lineTo(1080, 1920);
    c.closePath();
    c.fill();
  };
  ridge(1180, 260, 0.003, 4, '#E6C8F0', t * 6);
  ridge(1280, 200, 0.0045, 7, '#B49CE4', t * 12);
  ridge(1380, 140, 0.006, 9, '#6F6CC0', t * 20);

  const sea = c.createLinearGradient(0, 1380, 0, 1840);
  sea.addColorStop(0, '#C2DCF4');
  sea.addColorStop(1, '#6C8ED0');
  c.fillStyle = sea;
  c.fillRect(0, 1380, 1080, 540);
  c.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 9; i++) c.fillRect(540 - (200 - i * 18) + Math.sin(t * 2 + i) * 20, 1410 + i * 30, (200 - i * 18) * 2, 10);

  // giant droplet hero rising out of the sea (evaporation)
  const rise = ease.outCubic(seg(t, 0, 1.2));
  const dy = 1260 - rise * 120 + Math.sin(t * 1.6) * 12;
  const dg = c.createRadialGradient(470, dy - 40, 20, 540, dy, 260);
  dg.addColorStop(0, '#FFFFFF');
  dg.addColorStop(0.45, '#5E9BE0');
  dg.addColorStop(1, '#1E3F8F');
  c.fillStyle = dg;
  c.beginPath();
  c.moveTo(540, dy - 330);
  c.bezierCurveTo(590, dy - 210, 720, dy - 110, 720, dy + 30);
  c.arc(540, dy + 30, 180, 0, Math.PI);
  c.bezierCurveTo(360, dy - 110, 490, dy - 210, 540, dy - 330);
  c.fill();
  c.restore();

  // ---- print it
  print.halftone(ctx, src, { mode: 'riso', riso: INKS, paper: PAPER, cell: 17, misregister: 2.6, wobble: 1.2, texture: 0.12, gain: 0.8, t });
  print.grain(ctx, { opacity: 0.1, t, animate: true, mode: 'multiply' });
  // arch outline printed in blue, slightly off-register like the dots
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = BLUE;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(93, 1843);
  ctx.lineTo(93, 1083);
  ctx.arc(543, 1083, 450, Math.PI, 0);
  ctx.lineTo(993, 1843);
  ctx.stroke();
  ctx.restore();

  // ---- crisp type, multiplied into the paper
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.textAlign = 'center';
  const slam = ease.outExpo(seg(t, 0.1, 0.5));
  ctx.font = '230px "Anton"';
  ctx.fillStyle = BLUE;
  ctx.fillText('WATER', 540, 360 + (1 - slam) * -120);
  ctx.fillStyle = PINK;
  ctx.fillText('CYCLE', 540 + 6, 560 + (1 - slam) * 120);
  ctx.font = '700 28px "Space Mono"';
  ctx.fillStyle = BLUE;
  ctx.globalAlpha = seg(t, 0.6, 0.4);
  ctx.fillText('EVAPORATION → CONDENSATION → RAIN', 540, 600);
  ctx.textAlign = 'left';
  ctx.fillText('VOL. 03', 70, 110);
  ctx.textAlign = 'right';
  ctx.fillText('ISSUE · 1962', 1010, 110);
  ctx.restore();

  // hairline print frame with registration marks
  ctx.save();
  ctx.strokeStyle = BLUE;
  ctx.globalCompositeOperation = 'multiply';
  ctx.lineWidth = 3;
  ctx.strokeRect(46, 140, 988, 1720);
  for (const [x, y] of [[46, 140], [1034, 140], [46, 1860], [1034, 1860]]) {
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.moveTo(x - 24, y);
    ctx.lineTo(x + 24, y);
    ctx.moveTo(x, y - 24);
    ctx.lineTo(x, y + 24);
    ctx.stroke();
  }
  ctx.restore();
};
