import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface ColorToken {
  value: string;
  gradient?: string;
}
export interface TextStyle {
  size: string;
  lineHeight: string;
  weight: number;
}
export interface Tokens {
  themes: Record<'dark' | 'light' | 'hc', Record<string, ColorToken>>;
  fonts: Record<string, string[]>;
  text: Record<string, TextStyle>;
  space: Record<string, string>;
  radius: Record<string, string>;
  shadow: Record<string, string>;
  motion: Record<string, string>;
  size: Record<string, string>;
  z: Record<string, number>;
}

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- bentuk JSON W3C dibaca dinamis lalu dipetakan ke tipe di atas

const pick = (group: Raw, map: (t: Raw) => string): Record<string, string> =>
  Object.fromEntries(Object.entries(group).map(([k, t]) => [k, map(t)]));

export function parseTokens(raw: Raw): Tokens {
  const colors = (theme: Raw): Record<string, ColorToken> =>
    Object.fromEntries(
      Object.entries(theme).map(([k, t]) => [
        k,
        t['gradient'] ? { value: t['$value'], gradient: t['gradient'] } : { value: t['$value'] },
      ]),
    );
  return {
    themes: { dark: colors(raw['color'].dark), light: colors(raw['color'].light), hc: colors(raw['color'].hc) },
    fonts: Object.fromEntries(Object.entries<Raw>(raw['font'].family).map(([k, t]) => [k, t['$value']])),
    text: Object.fromEntries(
      Object.entries<Raw>(raw['font'].size).map(([k, t]) => [
        k,
        { size: t['$value'], lineHeight: t['lineHeight'], weight: t['weight'] },
      ]),
    ),
    space: pick(raw['space'], (t) => t['$value']),
    radius: pick(raw['radius'], (t) => t['$value']),
    shadow: pick(raw['shadow'], (t) => t['$value']),
    motion: pick(raw['motion'], (t) =>
      Array.isArray(t['$value']) ? `cubic-bezier(${t['$value'].join(', ')})` : t['$value'],
    ),
    size: pick(raw['size'], (t) => t['$value']),
    z: Object.fromEntries(Object.entries<Raw>(raw['z']).map(([k, t]) => [k, t['$value']])),
  };
}

export function loadTokens(root: string): Tokens {
  return parseTokens(JSON.parse(readFileSync(resolve(root, 'design/tokens.json'), 'utf8')));
}
