/*
 * Golden example — lowpoly-90s — "Water World" diorama (1080×1920, loops). Original models only.
 * Copy the STRUCTURE (one island diorama, matte facets, animated water, props planted with
 * heightAt, turntable + fog + vertex snap at low internal resolution, chrome-era title), never the topic.
 *
 * Built once: terrain island, houses, trees, rocks. Rebuilt per frame: water sheet, clouds' drift,
 * turntable rotation. Rain is 2D streaks under projected cloud positions.
 * Fonts: Chakra Petch 700 (title) + VT323 (HUD).
 */
(function () {
  const G0 = window.GerakStudio;
  let island = null;
  function build(G) {
    const { iso, lowpoly } = G;
    const m = iso.mesh();
    lowpoly.terrain(m, { size: 640, cells: 12, height: 170, seed: 21, water: 0.36, skirt: 60, freq: 2.0, lake: 'hole' });
    [[-200, -150], [-120, -230], [160, -200], [230, -110], [-230, 60], [-150, 190]].forEach(([x, y], i) =>
      lowpoly.tree(m, { x, y, z: m.heightAt(x, y) - 4, h: 90 + (i % 3) * 20, r: 30, leaf: i % 2 ? '#3F9E5A' : '#2E7D4F', round: i % 3 === 2 }),
    );
    [[60, -170], [-40, -120]].forEach(([x, y], i) => lowpoly.house(m, { x, y, z: m.heightAt(x, y) - 2, roof: i ? '#3D7DCA' : '#C8553D' }));
    lowpoly.rock(m, { x: 210, y: 150, z: m.heightAt(210, 150) - 12, r: 40, seed: 3 });
    lowpoly.rock(m, { x: -60, y: 230, z: m.heightAt(-60, 230) - 10, r: 30, seed: 8, color: '#9AA0AA' });
    return m;
  }

  (window.GERAK_EXAMPLES = window.GERAK_EXAMPLES || {})['lowpoly-90s'] = function lowpolyWaterCycle(ctx, t, G = G0) {
    const { iso, lowpoly, pixel, seg, ease } = G;
    iso.setLight({ dir: [0.55, 0.15, 0.85], sky: '#6A7FB5', ground: '#3A2E3A', rimStrength: 0.12, intensity: 1.1 });
    if (!island) island = build(G);

    const buf = pixel.buffer(ctx, { scale: 2, key: 'lowpoly-ex' });
    const c = buf.ctx;
    const sky = c.createLinearGradient(0, 0, 0, 1920);
    sky.addColorStop(0, '#24306E');
    sky.addColorStop(0.45, '#7E6CB8');
    sky.addColorStop(0.75, '#F2A7B5');
    sky.addColorStop(1, '#FCD9A8');
    c.fillStyle = sky;
    c.fillRect(0, 0, 1080, 1920);
    // low-poly sun: a flat 8-gon with a faceted ring
    c.fillStyle = 'rgba(255,224,170,0.35)';
    c.beginPath();
    for (let i = 0; i < 8; i++) c.lineTo(800 + Math.cos((i / 8) * Math.PI * 2 + 0.2) * 190, 640 + Math.sin((i / 8) * Math.PI * 2 + 0.2) * 190);
    c.fill();
    c.fillStyle = '#FFE3A8';
    c.beginPath();
    for (let i = 0; i < 8; i++) c.lineTo(800 + Math.cos((i / 8) * Math.PI * 2) * 120, 640 + Math.sin((i / 8) * Math.PI * 2) * 120);
    c.fill();

    // per-frame scene: island (rotated), water sheet, drifting clouds
    // water first (the terrain's lake is a hole), then the island on top
    const spin = iso.xform({ spin: t * 0.22 });
    const turn = (mesh) => {
      const out = iso.mesh();
      for (const f of mesh.faces) out.faces.push(Object.assign({}, f, { pts: f.pts.map((p) => spin(p[0], p[1], p[2])) }));
      return out;
    };
    const water = iso.mesh();
    lowpoly.water(water, { size: 630, cells: 14, z: island.waterZ - 3, t, amp: 3, color: '#3D8BD4', alpha: 1 });
    const view = turn(island);
    const cloudPos = [[-140 + Math.sin(t * 0.5) * 30, 40, 300], [150, -60 + Math.cos(t * 0.4) * 30, 340]];
    const clouds = iso.mesh();
    cloudPos.forEach(([x, y, z], i) => lowpoly.cloud(clouds, { x, y, z, r: 46 - i * 6, seed: 5 + i }));
    view.merge(clouds);

    const cam = iso.camera({ cx: 540, cy: 1250, target: [0, 0, 90], zoom: 0.9 + 0.03 * Math.sin(t * 0.3), t, drift: 6 });
    const look = { snap: 4, fog: { color: '#F2B8C0', from: 300, to: -500, max: 0.32 } };
    turn(water).draw(c, cam, look);
    view.draw(c, cam, look);

    // rain streaks below the first cloud (2D, anchored to its projected position)
    const rc = cam.project(cloudPos[0][0], cloudPos[0][1], cloudPos[0][2]);
    c.strokeStyle = 'rgba(200,225,255,0.7)';
    c.lineWidth = 4;
    for (let i = 0; i < 14; i++) {
      const ph = (t * 1.4 + i * 0.071) % 1;
      const x = rc.x - 70 + (i % 7) * 22;
      const y = rc.y + 30 + ph * 220;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x - 6, y + 26);
      c.stroke();
    }
    pixel.present(ctx, buf, { palette: null });

    // chrome-era title + HUD
    ctx.save();
    ctx.textAlign = 'center';
    const pop = ease.outBack(seg(t, 0.1, 0.6));
    ctx.translate(540, 300);
    ctx.scale(pop, pop);
    ctx.font = '700 122px "Chakra Petch"';
    const chrome = ctx.createLinearGradient(0, -90, 0, 30);
    chrome.addColorStop(0, '#FFFFFF');
    chrome.addColorStop(0.5, '#B9D7FF');
    chrome.addColorStop(0.52, '#4A5FA8');
    chrome.addColorStop(1, '#E3F0FF');
    ctx.lineJoin = 'round';
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#1B1840';
    ctx.strokeText('WATER WORLD', 0, 0);
    ctx.fillStyle = chrome;
    ctx.fillText('WATER WORLD', 0, 0);
    ctx.font = '700 40px "Chakra Petch"';
    ctx.fillStyle = '#FFE3A8';
    ctx.fillText('— THE WATER CYCLE —', 0, 70);
    ctx.restore();
    ctx.save();
    ctx.font = '54px "VT323"';
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'top';
    ctx.fillText('RAIN  ' + String(60 + Math.floor((t * 7) % 30)).padStart(2, '0') + '%', 70, 70);
    ctx.textAlign = 'right';
    ctx.fillText('LV 01', 1010, 70);
    ctx.restore();
  };
})();
