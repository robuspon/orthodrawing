/**
 * Simplified flags (inline SVG, 30 × 20) for the language picker. Built-in so
 * the page stays self-contained and works where emoji flags do not (Windows,
 * and there are no emoji for Catalonia, the Basque Country or Galicia).
 */
import type { LangCode } from '../i18n';

/** Points of a five-pointed star with one tip at `rot` radians from "up". */
function star(cx: number, cy: number, r: number, rot = 0): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.382;
    pts.push(`${(cx + rr * Math.sin(a)).toFixed(2)},${(cy - rr * Math.cos(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/** Pentagram outline (Morocco): tips joined every second one. */
function pentagram(cx: number, cy: number, r: number): string {
  const tip = (i: number) => {
    const a = (i * 2 * Math.PI) / 5;
    return `${(cx + r * Math.sin(a)).toFixed(2)},${(cy - r * Math.cos(a)).toFixed(2)}`;
  };
  return [0, 2, 4, 1, 3].map(tip).join(' ');
}

const hStripes = (colors: string[]) =>
  colors.map((c, i) => `<rect y="${(i * 20) / colors.length}" width="30" height="${20 / colors.length + 0.01}" fill="${c}"/>`).join('');
const vStripes = (colors: string[]) => colors.map((c, i) => `<rect x="${i * 10}" width="10.01" height="20" fill="${c}"/>`).join('');

const FLAGS: Record<LangCode, string> = {
  es: `<rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/>`,
  ca:
    `<rect width="30" height="20" fill="#FCDD09"/>` +
    [1, 3, 5, 7].map((i) => `<rect y="${(i * 20) / 9}" width="30" height="${20 / 9}" fill="#DA121A"/>`).join(''),
  eu:
    `<rect width="30" height="20" fill="#D52B1E"/>` +
    `<path d="M0,0L30,20M30,0L0,20" stroke="#009B48" stroke-width="3"/>` +
    `<path d="M15,0V20M0,10H30" stroke="#FFF" stroke-width="2.6"/>`,
  gl: `<rect width="30" height="20" fill="#FFF"/><path d="M0,0L30,20" stroke="#0099D8" stroke-width="5"/>`,
  en:
    `<rect width="30" height="20" fill="#012169"/>` +
    `<path d="M0,0L30,20M30,0L0,20" stroke="#FFF" stroke-width="4"/>` +
    `<path d="M0,0L30,20M30,0L0,20" stroke="#C8102E" stroke-width="1.4"/>` +
    `<path d="M15,0V20M0,10H30" stroke="#FFF" stroke-width="6"/>` +
    `<path d="M15,0V20M0,10H30" stroke="#C8102E" stroke-width="3.4"/>`,
  fr: vStripes(['#0055A4', '#FFFFFF', '#EF4135']),
  de: hStripes(['#000000', '#DD0000', '#FFCE00']),
  pt:
    `<rect width="30" height="20" fill="#FF0000"/><rect width="12" height="20" fill="#006600"/>` +
    `<circle cx="12" cy="10" r="4.4" fill="none" stroke="#FFE000" stroke-width="1.4"/>` +
    `<path d="M9.8,7.6H14.2V10.8Q14.2,13 12,13.6Q9.8,13 9.8,10.8Z" fill="#FFF" stroke="#FF0000" stroke-width="0.9"/>`,
  it: vStripes(['#009246', '#FFFFFF', '#CE2B37']),
  ar:
    `<rect width="30" height="20" fill="#C1272D"/>` +
    `<polygon points="${pentagram(15, 10.4, 5)}" fill="none" stroke="#006233" stroke-width="1.1" stroke-linejoin="miter"/>`,
  ru: hStripes(['#FFFFFF', '#0039A6', '#D52B1E']),
  zh:
    `<rect width="30" height="20" fill="#EE1C25"/>` +
    `<polygon points="${star(5, 5, 3)}" fill="#FFFF00"/>` +
    [
      [10, 2],
      [12, 4],
      [12, 7],
      [10, 9],
    ]
      // Each small star points one tip at the centre of the big one.
      .map(([x, y]) => `<polygon points="${star(x, y, 1, Math.atan2(5 - x, y - 5))}" fill="#FFFF00"/>`)
      .join(''),
};

// The outer <svg> clips to its viewBox, so strokes running past the edges need no clipPath (and no ids).

/** A flag as an <svg> element (decorative: the language name is always next to it). */
export function flagSvg(code: LangCode): SVGSVGElement {
  // Static markup defined above, never user input.
  const tpl = document.createElement('template');
  tpl.innerHTML = `<svg class="flag" viewBox="0 0 30 20" width="24" height="16" aria-hidden="true" focusable="false">${FLAGS[code]}</svg>`;
  return tpl.content.firstElementChild as SVGSVGElement;
}
