/*
 * Golden example — vintage-comic — "Captain Droplet" (1080×1920, panels reveal in reading order).
 * Copy the STRUCTURE (page grid, panel reveal, Ben-Day tints, ONE burst per page, narration +
 * balloon, inked original characters, aged paper), never the topic or the character.
 *
 * Page: panel A (wide, hero bursting out of the sea with focus lines) → panel B (sun heating the
 *   sea) + panel C (cloud thunder burst). Fonts: Bangers (lettering) + Comic Neue 700 (narration).
 */
(window.GERAK_EXAMPLES = window.GERAK_EXAMPLES || {})['vintage-comic'] = function comicWaterCycle(ctx, t, G = window.GerakStudio) {
  const { comic, print, cartoon, seg, ease } = G;
  const INK = '#16141A';
  const RED = '#E5302C';
  const YEL = '#FFD23A';
  const BLUE = '#2F80C9';

  ctx.fillStyle = '#F2E3C2';
  ctx.fillRect(0, 0, 1080, 1920);

  // inked helpers --------------------------------------------------------------
  // outline first at double width, then fill: overlapping sub-shapes merge into one inked silhouette
  const inked = (c, path, fill, w = 8) => {
    c.lineWidth = w * 2;
    c.strokeStyle = INK;
    c.lineJoin = 'round';
    c.stroke(path);
    c.fillStyle = fill;
    c.fill(path);
  };
  function droplet(c, x, y, s, rot) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(s, s);
    // cape
    const cape = new Path2D();
    cape.moveTo(-60, 10);
    cape.quadraticCurveTo(-150, 120 + Math.sin(t * 9) * 16, -40, 230);
    cape.quadraticCurveTo(10, 150, 60, 10);
    cape.closePath();
    c.fillStyle = RED;
    c.fill(cape);
    c.lineWidth = 8;
    c.strokeStyle = INK;
    c.stroke(cape);
    // body
    const body = new Path2D();
    body.moveTo(0, -190);
    body.bezierCurveTo(40, -110, 120, -40, 120, 40);
    body.arc(0, 40, 120, 0, Math.PI);
    body.bezierCurveTo(-120, -40, -40, -110, 0, -190);
    c.fillStyle = '#7CC6F2';
    c.fill(body);
    c.save();
    c.clip(body);
    print.screenTone(c, { x: -130, y: -200, w: 260, h: 370, color: BLUE, r: 4.5, cell: 15 });
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.ellipse(-55, -30, 18, 40, 0.4, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.lineWidth = 9;
    c.strokeStyle = INK;
    c.stroke(body);
    // mask + determined eyes
    c.fillStyle = YEL;
    c.beginPath();
    c.roundRect(-95, -5, 190, 56, 26);
    c.fill();
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.ellipse(-40, 22, 22, 15, -0.2, 0, Math.PI * 2);
    c.ellipse(40, 22, 22, 15, 0.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = INK;
    c.beginPath();
    c.arc(-34, 24, 8, 0, Math.PI * 2);
    c.arc(46, 24, 8, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 7;
    c.beginPath();
    c.arc(0, 90, 34, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
    // emblem
    c.fillStyle = YEL;
    c.beginPath();
    c.arc(0, 130, 22, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 5;
    c.stroke();
    c.restore();
  }

  // PANEL A — hero bursts out of the sea ---------------------------------------
  comic.panel(ctx, {
    x: 60, y: 110, w: 960, h: 900, tilt: -0.01, progress: seg(t, 0, 0.5),
    draw: (c) => {
      c.fillStyle = '#FFE9A8';
      c.fillRect(60, 110, 960, 900);
      print.screenTone(c, { x: 60, y: 110, w: 960, h: 900, color: '#F6B23A', r: 5, cell: 18 });
      comic.focusLines(c, { x: 560, y: 520, r0: 230, r1: 1100, count: 70, t, alpha: 0.85 });
      // sea with inked wave crests
      c.fillStyle = BLUE;
      c.fillRect(60, 830, 960, 200);
      print.screenTone(c, { x: 60, y: 830, w: 960, h: 200, color: '#1B4F8A', r: 5, cell: 16 });
      c.strokeStyle = INK;
      c.lineWidth = 7;
      c.beginPath();
      for (let x = 60; x <= 1020; x += 60) {
        c.moveTo(x, 840);
        c.quadraticCurveTo(x + 30, 800 + Math.sin(t * 5 + x) * 8, x + 60, 840);
      }
      c.stroke();
      // splash drops
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.28;
        const r = 230 + ((t * 300 + i * 40) % 160);
        const sp = new Path2D();
        sp.ellipse(560 + Math.cos(a) * r, 820 + Math.sin(a) * r * 0.7, 14, 22, a + Math.PI / 2, 0, Math.PI * 2);
        c.fillStyle = '#9ED8F7';
        c.fill(sp);
        c.lineWidth = 5;
        c.strokeStyle = INK;
        c.stroke(sp);
      }
      const rise = ease.outBack(seg(t, 0.3, 0.7));
      droplet(c, 560, 900 - rise * 360 + Math.sin(t * 3) * 10, 1.25, -0.12);
    },
  });
  comic.captionBox(ctx, { x: 90, y: 80, w: 560, text: 'Meanwhile, the sun turns up the heat on the sea…', progress: seg(t, 0.25, 0.4), size: 32 });
  comic.sfx(ctx, { text: 'WHOOSH!', x: 820, y: 300, size: 120, fill: YEL, rotate: 0.12, progress: seg(t, 0.6, 0.4) });

  // PANEL B — the sun ------------------------------------------------------------
  comic.panel(ctx, {
    x: 60, y: 1060, w: 450, h: 640, tilt: 0.012, progress: seg(t, 0.9, 0.45),
    draw: (c) => {
      c.fillStyle = '#FFF3D6';
      c.fillRect(60, 1060, 450, 640);
      print.screenTone(c, { x: 60, y: 1060, w: 450, h: 640, color: '#F6A6B2', r: 4, cell: 16 });
      const sun = new Path2D();
      sun.arc(285, 1330, 130, 0, Math.PI * 2);
      c.save();
      c.translate(285, 1330);
      c.rotate(t * 0.4);
      c.fillStyle = YEL;
      c.strokeStyle = INK;
      c.lineWidth = 6;
      for (let i = 0; i < 12; i++) {
        c.rotate(Math.PI / 6);
        c.beginPath();
        c.moveTo(-26, -140);
        c.lineTo(0, -205);
        c.lineTo(26, -140);
        c.closePath();
        c.fill();
        c.stroke();
      }
      c.restore();
      inked(c, sun, YEL, 8);
      c.fillStyle = INK;
      c.beginPath();
      c.arc(245, 1310, 11, 0, Math.PI * 2);
      c.arc(325, 1310, 11, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 7;
      c.beginPath();
      c.arc(285, 1365, 34, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
      // heat waves rising
      c.strokeStyle = RED;
      c.lineWidth = 7;
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        for (let y = 1660; y >= 1500; y -= 8) c.lineTo(170 + k * 115 + Math.sin(y * 0.08 + t * 6 + k) * 10, y);
        c.stroke();
      }
    },
  });

  // PANEL C — cloud thunder burst (the page's ONE burst) --------------------------
  comic.panel(ctx, {
    x: 560, y: 1060, w: 460, h: 640, tilt: -0.015, progress: seg(t, 1.2, 0.45),
    draw: (c) => {
      c.fillStyle = '#5FB0E5';
      c.fillRect(560, 1060, 460, 640);
      print.screenTone(c, { x: 560, y: 1060, w: 460, h: 640, color: '#2F6FB0', r: 4.5, cell: 16 });
      comic.burst(c, { x: 790, y: 1300, r: 250, spikes: 14, inner: 0.6, fill: YEL, progress: seg(t, 1.5, 0.4), t, seed: 7 });
      const cl = new Path2D();
      cl.ellipse(790, 1440, 170, 70, 0, 0, Math.PI * 2);
      cl.ellipse(710, 1400, 80, 70, 0, 0, Math.PI * 2);
      cl.ellipse(850, 1385, 100, 85, 0, 0, Math.PI * 2);
      inked(c, cl, '#E8EEF5', 8);
      c.fillStyle = INK;
      c.beginPath();
      c.ellipse(750, 1420, 10, 14, 0, 0, Math.PI * 2);
      c.ellipse(830, 1420, 10, 14, 0, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 8;
      c.beginPath();
      c.moveTo(725, 1398);
      c.lineTo(765, 1408);
      c.moveTo(855, 1398);
      c.lineTo(815, 1408);
      c.stroke();
      const bolt = new Path2D();
      bolt.moveTo(800, 1500);
      bolt.lineTo(760, 1590);
      bolt.lineTo(800, 1585);
      bolt.lineTo(770, 1680);
      bolt.lineTo(850, 1565);
      bolt.lineTo(810, 1570);
      bolt.lineTo(840, 1500);
      bolt.closePath();
      c.fillStyle = YEL;
      c.fill(bolt);
      c.lineWidth = 6;
      c.stroke(bolt);
      comic.sfx(c, { text: 'KRAKOOM!', x: 790, y: 1170, size: 92, fill: RED, rotate: -0.08, progress: seg(t, 1.6, 0.4) });
    },
  });
  cartoon.drawSpeechBubble(ctx, { x: 300, y: 1790, w: 470, h: 130, tailX: 260, tailY: 1690, text: 'THAT’S HOW RAIN IS BORN!', font: '44px "Bangers"', stroke: INK, textColor: INK, progress: seg(t, 1.9, 0.4), radius: 60 });

  comic.agePaper(ctx, { strength: 0.3 });
};
