/*
 * Golden example — pixel-8bit — "Level 1: Catch the Rain" (1080×1920, loops). Original sprites only.
 * Copy the STRUCTURE (8× grid, flat 16-colour palette, 3 parallax planes, stepped motion, item
 * pickups as story beats, crisp HUD), never the topic or the hero.
 *
 * Buffer (scale 8): 0 flat sky + sun  1 far hills  2 clouds dripping rain  3 near hills + bushes
 *   4 floating blocks + droplet items  5 ground tiles + hero (robot with a bucket)
 * After present(): crisp HUD (score, drops, hearts) and the level card.
 * Font: Press Start 2P only.
 */
(window.GERAK_EXAMPLES = window.GERAK_EXAMPLES || {})['pixel-8bit'] = function pixel8WaterCycle(ctx, t, G = window.GerakStudio) {
  const { pixel, seg, ease } = G;
  const ts = pixel.step(t, 10);
  const buf = pixel.buffer(ctx, { scale: 8 });
  const c = buf.ctx;
  const P = { k: '#0B0B14', w: '#F4F4F0', x: '#A3A7B5', y: '#FFD447', o: '#FF8A3D', r: '#E0364F', c: '#9BE7FF', b: '#3A4BA8', s: '#4FA4F7', g: '#2E9E48', l: '#93E04C', n: '#8C5430', d: '#5A3526' };
  const scroll = (speed, wrap) => (((-ts * speed) % wrap) + wrap) % wrap;

  // 0 — sky + sun
  c.fillStyle = P.s;
  c.fillRect(0, 0, 1080, 1920);
  c.fillStyle = P.y;
  c.fillRect(840, 600, 144, 144);
  c.fillStyle = P.w;
  c.fillRect(864, 624, 40, 40);

  // 1 — far hills (big blocky domes)
  c.fillStyle = P.c;
  for (let i = -1; i < 4; i++) {
    const x = scroll(16, 1440) + i * 480 - 240;
    c.beginPath();
    c.arc(x + 240, 1500, 300, Math.PI, 0);
    c.fill();
  }
  c.fillStyle = P.l;
  for (let i = -1; i < 5; i++) {
    const x = scroll(30, 1360) + i * 340 - 170;
    c.beginPath();
    c.arc(x + 170, 1520, 210, Math.PI, 0);
    c.fill();
  }

  // 2 — clouds dripping rain
  for (let i = 0; i < 3; i++) {
    const cx = ((i * 420 - ts * 60) % 1500 + 1500) % 1500 - 200;
    const cy = 620 + i * 120;
    pixel.sprite(c, pixel.art.cloud, { x: cx, y: cy, px: 16, colors: P });
    if (i !== 1) continue;
    c.fillStyle = P.c;
    for (let k = 0; k < 5; k++) {
      const ph = (ts * 1.6 + k * 0.2) % 1;
      c.fillRect(cx - 100 + k * 48, cy + 60 + ph * 420, 8, 24);
    }
  }

  // 3 — near hills + bushes
  c.fillStyle = P.g;
  for (let i = -1; i < 4; i++) {
    const x = scroll(70, 1200) + i * 400 - 200;
    c.beginPath();
    c.arc(x + 200, 1560, 160, Math.PI, 0);
    c.fill();
  }
  for (let i = 0; i < 4; i++) pixel.sprite(c, pixel.art.bush, { x: ((i * 300 - ts * 160) % 1300 + 1300) % 1300 - 100, y: 1536, px: 16, anchor: 'bottom', colors: P });

  // 4 — floating blocks with droplet items
  const BLOCK = ['kkkkkkkk', 'kwwcccck', 'kwccccck', 'kcccccbk', 'kccccbbk', 'kcccbbbk', 'kcbbbbbk', 'kkkkkkkk']; // ice blocks
  const bx = ((600 - ts * 160) % 1400 + 1400) % 1400 - 100;
  for (let i = 0; i < 3; i++) pixel.sprite(c, BLOCK, { x: bx + i * 128, y: 900, px: 16, anchor: 'topleft', colors: P });
  for (let i = 0; i < 3; i++) {
    const bob = pixel.snap(Math.sin(t * 5 + i) * 12, 8);
    pixel.sprite(c, pixel.art.droplet, { x: bx + 64 + i * 128, y: 830 + bob, px: 12, colors: P });
  }

  // 5 — ground tiles + hero (a small original robot carrying a bucket)
  const TOP = ['llllllll', 'gglggglg', 'gggggggg', 'nnnnnnnn', 'nnndnnnn', 'nnnnnndn', 'ndnnnnnn', 'nnnnnnnn'];
  const DIRT = ['nnnnnnnn', 'nndnnnnn', 'nnnnnndn', 'nnnnnnnn', 'ndnnnnnn', 'nnnnndnn', 'nnnnnnnn', 'nnndnnnn'];
  const tx = -(((ts * 160) % 128) + 128) % 128;
  for (let x = tx; x < 1080 + 128; x += 128) {
    pixel.sprite(c, TOP, { x, y: 1536, px: 16, anchor: 'topleft', colors: P });
    for (let y = 1664; y < 1920; y += 128) pixel.sprite(c, DIRT, { x, y, px: 16, anchor: 'topleft', colors: P });
  }
  const jump = Math.max(0, Math.sin(t * 3.2)) * 220;
  const f = pixel.frame(t, 8, 2);
  const ROBOT = [
    '....yy......',
    '.....k......',
    '..kkkkkkk...',
    '.kwwwwwwwk..',
    '.kwkkkkkwk..',
    '.kwkckckwk..',
    '.kwkkkkkwk..',
    '.kwwwwwwwk..',
    '..kooooook..',
    '.kooyyyookxx',
    '.koooooookcx',
    '..kkkkkkk.xx',
    f ? '..kk...kk...' : '...kk.kk....',
    f ? '.kkk...kkk..' : '..kkk.kkk...',
  ];
  pixel.sprite(c, ROBOT, { x: pixel.snap(360, 8), y: pixel.snap(1536 - jump, 8), px: 12, anchor: 'bottom', colors: P });

  pixel.present(ctx, buf, { palette: 'eightBit' });

  // crisp HUD + level card
  ctx.save();
  ctx.font = '34px "Press Start 2P"';
  ctx.textBaseline = 'top';
  ctx.lineWidth = 10;
  ctx.strokeStyle = P.k;
  ctx.fillStyle = P.w;
  const score = String(1200 + Math.floor(t * 4) * 50).padStart(6, '0');
  ctx.strokeText('SCORE', 60, 70);
  ctx.fillText('SCORE', 60, 70);
  ctx.strokeText(score, 60, 120);
  ctx.fillText(score, 60, 120);
  pixel.sprite(ctx, pixel.art.droplet, { x: 700, y: 72, px: 8, anchor: 'topleft', colors: P, outline: P.k });
  ctx.strokeText('x07', 780, 95);
  ctx.fillText('x07', 780, 95);
  for (let i = 0; i < 3; i++) pixel.sprite(ctx, pixel.art.heart, { x: 700 + i * 76, y: 160, px: 8, anchor: 'topleft', colors: P, outline: P.k });
  const card = ease.outBack(seg(t, 0.2, 0.5));
  ctx.translate(540, 420);
  ctx.scale(card, card);
  ctx.fillStyle = P.k;
  ctx.fillRect(-400, -110, 800, 220);
  ctx.fillStyle = P.w;
  ctx.fillRect(-388, -98, 776, 8);
  ctx.fillRect(-388, 90, 776, 8);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '40px "Press Start 2P"';
  ctx.fillStyle = P.y;
  ctx.fillText('LEVEL 1', 0, -36);
  ctx.font = '36px "Press Start 2P"';
  ctx.fillStyle = P.w;
  ctx.fillText('CATCH THE RAIN', 0, 34);
  ctx.restore();
};
