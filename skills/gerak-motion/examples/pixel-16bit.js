/*
 * Golden example — pixel-16bit — "Stage 2: The Rain" (1080×1920, loops). Original sprites only.
 * Copy the STRUCTURE (low-res buffer → palette snap, parallax planes, outlined sprites, crisp HUD), never the topic.
 *
 * Buffer layers (scale 4): 0 dusk sky gradient (dithered)  1 far mountains  2 rain cloud bank
 *   3 mid forest ridge  4 lake with sky reflection + ripples  5 grass ledge + sprites + rain
 * After present(): scanlines, then crisp HUD (hearts, drops counter, stage card).
 * Fonts: Pixelify Sans 700 (titles) + VT323 (HUD numbers).
 */
(window.GERAK_EXAMPLES = window.GERAK_EXAMPLES || {})['pixel-16bit'] = function pixel16WaterCycle(ctx, t, G = window.GerakStudio) {
  const { pixel, ink, seg, ease } = G;
  const ts = pixel.step(t, 15);
  const buf = pixel.buffer(ctx, { scale: 4 });
  const c = buf.ctx;

  // 0 — sky
  const sky = c.createLinearGradient(0, 0, 0, 1250);
  sky.addColorStop(0, '#1B1E3D');
  sky.addColorStop(0.45, '#6B3A8C');
  sky.addColorStop(0.8, '#F27A4A');
  sky.addColorStop(1, '#FFB35A');
  c.fillStyle = sky;
  c.fillRect(0, 0, 1080, 1920);
  c.fillStyle = '#FFE27A';
  c.beginPath();
  c.arc(760, 980, 120, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#F7F4EA';
  for (let i = 0; i < 26; i++) c.fillRect((i * 397) % 1080, (i * 211) % 560, 6, 6);

  // 1 — far mountains, 2 — cloud bank, 3 — forest ridge (each plane scrolls at its own speed)
  ink.ridge(c, { y: 1080, amp: 320, freq: 0.0028, seed: 3, color: '#3A1F52', offset: ts * 20 });
  c.fillStyle = '#55566A';
  for (let i = 0; i < 5; i++) {
    const x = ((i * 300 - ts * 35) % 1500 + 1500) % 1500 - 200;
    c.beginPath();
    c.ellipse(x, 520 + (i % 2) * 70, 170, 54, 0, 0, Math.PI * 2);
    c.ellipse(x + 80, 490 + (i % 2) * 70, 110, 60, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#8AA6E8';
  for (let i = 0; i < 60; i++) {
    const ph = (ts * 1.4 + i * 0.137) % 1;
    c.fillRect((i * 173 + ts * 40) % 1080, 560 + ph * 900, 4, 28);
  }
  ink.ridge(c, { y: 1210, amp: 170, freq: 0.005, seed: 8, color: '#12301F', offset: ts * 70, trees: 9, treeH: 140 });

  // 4 — lake: mirrored sky colours + shimmering ripples
  const lake = c.createLinearGradient(0, 1240, 0, 1560);
  lake.addColorStop(0, '#F27A4A');
  lake.addColorStop(0.4, '#6B3A8C');
  lake.addColorStop(1, '#1B1E3D');
  c.fillStyle = lake;
  c.fillRect(0, 1240, 1080, 320);
  ink.ripples(c, { x: 760, y: 1260, w: 420, h: 260, t: ts, color: '#FFE27A', count: 14 });

  // 5 — grass ledge, sprites
  c.fillStyle = '#1F5A35';
  c.fillRect(0, 1540, 1080, 380);
  c.fillStyle = '#2F8A45';
  c.fillRect(0, 1540, 1080, 20);
  c.fillStyle = '#5DB84E';
  for (let x = -((ts * 140) % 48); x < 1080; x += 48) c.fillRect(x, 1532, 24, 12);
  pixel.sprite(c, pixel.art.bush, { x: 160, y: 1540, px: 8, anchor: 'bottom', outline: '#0E0F1F' });
  pixel.sprite(c, pixel.art.pine, { x: 960, y: 1540, px: 12, anchor: 'bottom', outline: '#0E0F1F' });

  // hero: original explorer with an umbrella, 2-frame walk
  const f = pixel.frame(t, 6, 2);
  const HERO = [
    '....rrrrrr....',
    '..rrrrrrrrrr..',
    '.rrwrrrrrrrrr.',
    'rrrrrrrrrrrrrr',
    '......n.......',
    '.....gggg.....',
    '....gssssg....',
    '....gskskg....',
    '....gssssg....',
    '.....oooon....',
    '....oooooon...',
    '....oooooo....',
    '.....b..b.....',
    f ? '....kk..kk....' : '.....kk.kk....',
  ];
  pixel.sprite(c, HERO, { x: 420, y: 1540, px: 12, anchor: 'bottom', outline: '#0E0F1F', colors: { r: '#D8434A', w: '#FFB35A', n: '#8A5636', g: '#1E6F7A', s: '#F6DDB0', k: '#0E0F1F', o: '#F27A4A', b: '#2B3466' } });
  // collectible drops bob above the path
  for (let i = 0; i < 3; i++) {
    const bob = pixel.snap(Math.sin(t * 4 + i) * 10, 4);
    pixel.sprite(c, pixel.art.droplet, { x: 640 + i * 110, y: 1380 + bob, px: 8, outline: '#0E0F1F' });
  }
  pixel.present(ctx, buf, { palette: 'sixteenBit', dither: 0.6 });
  pixel.scanlines(ctx, { opacity: 0.1, vignette: 0.3 });

  // crisp HUD
  ctx.save();
  for (let i = 0; i < 3; i++) pixel.sprite(ctx, pixel.art.heart, { x: 70 + i * 74, y: 110, px: 8, anchor: 'topleft', outline: '#0E0F1F' });
  pixel.sprite(ctx, pixel.art.droplet, { x: 820, y: 104, px: 7, anchor: 'topleft', outline: '#0E0F1F' });
  ctx.font = '72px "VT323"';
  ctx.fillStyle = '#F7F4EA';
  ctx.textBaseline = 'top';
  ctx.fillText('x 07', 890, 104);
  const card = ease.outBack(seg(t, 0.2, 0.5));
  ctx.translate(540, 330);
  ctx.scale(card, card);
  ctx.fillStyle = 'rgba(14,15,31,0.82)';
  ctx.fillRect(-380, -95, 760, 190);
  ctx.strokeStyle = '#FFE27A';
  ctx.lineWidth = 8;
  ctx.strokeRect(-380, -95, 760, 190);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 46px "Pixelify Sans"';
  ctx.fillStyle = '#FFB35A';
  ctx.fillText('STAGE 2', 0, -40);
  ctx.font = '700 84px "Pixelify Sans"';
  ctx.fillStyle = '#F7F4EA';
  ctx.fillText('THE RAIN', 0, 30);
  ctx.restore();
};
