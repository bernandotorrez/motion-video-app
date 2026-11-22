/** Aturan CSS global untuk elemen di kanvas (SVG inline mengisi kotaknya, pewarnaan ulang SVG). */
export const STAGE_CSS = `
[data-gk-svg] > svg { display: block; width: 100%; height: 100%; }
[data-gk-colorize] svg, [data-gk-colorize] svg * { fill: currentColor; stroke: none; }
[data-gk-img] { display: block; width: 100%; height: 100%; }
`;

export function StageStyles() {
  return <style data-gk-stage dangerouslySetInnerHTML={{ __html: STAGE_CSS }} />;
}
