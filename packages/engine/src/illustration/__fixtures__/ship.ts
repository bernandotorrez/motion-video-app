/**
 * Prop uji: kapal layar sederhana dengan bagian bernama dan variabel palet. BUKAN aset produk (aset desainer ada di
 * pustaka tema, T-154); dipakai tes dan uji visual. Berkas yang sama: visual/assets/test-ship.svg (dijaga tes).
 */
export const SHIP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
<g id="part-hull" data-pivot="0.5,0.5"><path d="M40 190 L360 190 L320 250 L80 250 Z" fill="var(--p-primary)" stroke="var(--p-ink)" stroke-width="6"/></g>
<rect id="mast" x="196" y="40" width="8" height="150" fill="var(--p-ink)"/>
<g id="part-sail-front" data-pivot="0.5,1"><path d="M204 50 L204 180 L320 180 Z" fill="var(--p-surface)" stroke="var(--p-ink)" stroke-width="5"/></g>
<g id="part-flag" data-pivot="0,0.5"><path d="M204 40 L204 70 L250 55 Z" fill="var(--p-accent)"/></g>
</svg>`;
