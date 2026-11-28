CODE ELEMENT (`type: "code"`, Pro): a sandboxed JavaScript drawing function for the ONE hero "mechanism" visual that the
element catalog cannot express (light scattering, a travelling wave, an orbit with a trail, particles flowing through a
process, a growing diagram). Never use it for text, icons, backgrounds, or anything a built-in element already does.
- Max ONE code element per scene. Required: `mode` ("svg" or "canvas"), `source`, `transform.width` and
  `transform.height` (> 0), and `a11yLabel` (one sentence describing what it shows).
- `source` is the BODY of `function (api) { … }` (max 8000 chars). It is re-run from scratch every frame: keep no state,
  derive everything from time. No `import`, `require`, `fetch`, `eval`, timers, DOM, or network — they do not exist.
- `api`: `frame` (local frame, 0 = element start), `t` (seconds), `p` (0..1 over the element's life), `fps`,
  `w`/`h` (pixels), `u` (pixels per canvas unit), `seed`, `props` (values from `props`, colors already hex),
  `rand(i)` (deterministic 0..1 for index i; Math.random is also seeded), `ease.in/out/inOut/spring(x)`,
  `ctx` (CanvasRenderingContext2D, canvas mode only).
- svg mode: `return` an SVG markup string (contents of `<svg viewBox="0 0 w h">`). canvas mode: draw on `api.ctx`
  (already cleared).
- Put every color and key number in `props` (`[{ "name": "color", "value": "$accent" }, { "name": "speed", "value": 1.2 }]`)
  so the user can tweak it; use theme tokens for colors.
- Keep it in BEATS like any element: animate in over the first ~20% of `p`, show the mechanism, settle. Use `ease`.
- Visual craft inside `code`: use gradients (`linearGradient`/`radialGradient` in SVG, `createRadialGradient` in Canvas), glowing rim strokes,
  layered parallax scrolling strips (e.g. repeating distant mountains, trees, utility poles, road dashes at distinct speeds `0.2x / 0.5x / 1.0x`),
  rotating spoked wheels or turbine blades, translucent headlight/spotlight cones, smooth tapered trails, and subtle organic micro-motion
  (quantized 6-fps contour wobble or gentle harmonic breathing) — never bare unstyled primitives on empty space.
- Titles and labels stay separate `text` elements (theme fonts are not available inside the sandbox).

Example A — light scattering (svg):
{"id":"hamburan","name":"Hamburan cahaya","type":"code","from":6,"depth":0.15,"mode":"svg","a11yLabel":"Sinar putih mengenai partikel lalu memantul ke segala arah sebagai panah biru","transform":{"x":0,"y":80,"width":800,"height":800},"props":[{"name":"ray","value":"$ink"},{"name":"blue","value":"$accent2"},{"name":"count","value":10}],"source":"const cx=api.w/2, cy=api.h/2, P=api.props; const hit=api.ease.out(Math.min(1,api.p*3)); let s='<line x1=\"0\" y1=\"'+cy+'\" x2=\"'+(cx*hit)+'\" y2=\"'+cy+'\" stroke=\"'+P.ray+'\" stroke-width=\"'+(8*api.u)+'\" stroke-linecap=\"round\"/>'; s+='<circle cx=\"'+cx+'\" cy=\"'+cy+'\" r=\"'+(30*api.u)+'\" fill=\"'+P.blue+'\" opacity=\"0.9\"/>'; const out=api.ease.out(Math.max(0,Math.min(1,(api.p-0.33)*2))); for(let i=0;i<P.count;i++){const a=i/P.count*Math.PI*2+api.t*0.4, r=out*api.w*0.42; s+='<line x1=\"'+cx+'\" y1=\"'+cy+'\" x2=\"'+(cx+Math.cos(a)*r)+'\" y2=\"'+(cy+Math.sin(a)*r)+'\" stroke=\"'+P.blue+'\" stroke-width=\"'+(5*api.u)+'\" stroke-linecap=\"round\" opacity=\"'+(0.4+0.6*api.rand(i))+'\"/>';} return s;"}

Example B — travelling wave with props (svg):
{"id":"gelombang","name":"Gelombang biru","type":"code","from":4,"depth":0.2,"mode":"svg","a11yLabel":"Gelombang biru pendek merambat cepat dari kiri ke kanan","transform":{"x":0,"y":-100,"width":900,"height":260},"props":[{"name":"color","value":"$accent2"},{"name":"amp","value":60},{"name":"wavelength","value":120},{"name":"speed","value":2}],"source":"const P=api.props, mid=api.h/2, grow=api.ease.out(Math.min(1,api.p*4)); const pts=[]; for(let x=0;x<=api.w*grow;x+=4){pts.push(x.toFixed(1)+','+(mid+Math.sin((x/(P.wavelength*api.u))*Math.PI*2-api.t*P.speed*Math.PI*2)*P.amp*api.u).toFixed(1));} return '<polyline fill=\"none\" stroke=\"'+P.color+'\" stroke-width=\"'+(8*api.u)+'\" stroke-linecap=\"round\" points=\"'+pts.join(' ')+'\"/>';"}

Example C — orbit with a fading trail (canvas):
{"id":"orbit","name":"Orbit bulan","type":"code","from":8,"depth":0.25,"mode":"canvas","a11yLabel":"Bulan kecil mengorbit bumi dan meninggalkan jejak cahaya","transform":{"x":0,"y":0,"width":700,"height":700},"props":[{"name":"planet","value":"$primary"},{"name":"moon","value":"$ink"},{"name":"period","value":4}],"source":"const c=api.ctx, P=api.props, cx=api.w/2, cy=api.h/2, R=api.w*0.36; c.fillStyle=P.planet; c.beginPath(); c.arc(cx,cy,60*api.u,0,Math.PI*2); c.fill(); for(let k=24;k>=0;k--){const tt=api.t-k*0.04, a=tt/P.period*Math.PI*2; c.globalAlpha=(1-k/25)*0.8; c.fillStyle=P.moon; c.beginPath(); c.arc(cx+Math.cos(a)*R,cy+Math.sin(a)*R*0.55,(k===0?18:10)*api.u,0,Math.PI*2); c.fill();} c.globalAlpha=1;"}
