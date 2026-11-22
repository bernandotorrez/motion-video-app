export type KbdPlatform = 'mac' | 'other';

const MAC: Record<string, string> = { Mod: '⌘', Cmd: '⌘', Ctrl: '⌃', Shift: '⇧', Alt: '⌥', Enter: '⏎', Backspace: '⌫', Delete: '⌦', Esc: '⎋', Tab: '⇥', Up: '↑', Down: '↓', Left: '←', Right: '→', Space: '␣' };
const OTHER: Record<string, string> = { Mod: 'Ctrl', Cmd: 'Win', Ctrl: 'Ctrl', Shift: 'Shift', Alt: 'Alt', Enter: 'Enter', Backspace: '⌫', Delete: 'Del', Esc: 'Esc', Tab: 'Tab', Up: '↑', Down: '↓', Left: '←', Right: '→', Space: 'Space' };
/** Nama yang dibacakan pembaca layar untuk simbol (mis. ⌘ tidak dibacakan konsisten). */
const SPOKEN: Record<string, string> = { Mod: '', Cmd: 'Command', Ctrl: 'Control', Shift: 'Shift', Alt: 'Option', Enter: 'Enter', Backspace: 'Backspace', Delete: 'Delete', Esc: 'Escape', Tab: 'Tab', Up: 'Up arrow', Down: 'Down arrow', Left: 'Left arrow', Right: 'Right arrow', Space: 'Space' };

/** Mac atau bukan, dari lingkungan peramban; di luar peramban (SSR/tes) dianggap bukan Mac. */
export function detectPlatform(): KbdPlatform {
  const nav = (globalThis as { navigator?: { platform?: string; userAgent?: string } }).navigator;
  return /mac|iphone|ipad/i.test(`${nav?.platform ?? ''} ${nav?.userAgent ?? ''}`) ? 'mac' : 'other';
}

export interface KbdProps {
  /** Kombinasi tombol, mis. `['Mod', 'K']` atau `'Mod+Shift+Z'`. `Mod` = ⌘ di macOS dan Ctrl di Windows/Linux. */
  keys: string | readonly string[];
  platform?: KbdPlatform;
  className?: string;
  /** Murni dekoratif (disembunyikan dari pembaca layar): pintasan sudah diumumkan lewat `aria-keyshortcuts` pemiliknya. */
  decorative?: boolean;
}

const split = (keys: KbdProps['keys']): string[] => (typeof keys === 'string' ? keys.split('+') : [...keys]).map((k) => k.trim()).filter(Boolean);

export function Kbd({ keys, platform = detectPlatform(), className, decorative }: KbdProps) {
  const table = platform === 'mac' ? MAC : OTHER;
  const parts = split(keys);
  const spoken = parts.map((k) => (k === 'Mod' ? (platform === 'mac' ? 'Command' : 'Control') : (SPOKEN[k] ?? k))).join(' ');
  return (
    <kbd {...(decorative ? { 'aria-hidden': true } : {})} className={`inline-flex items-center gap-0.5 rounded-sm border border-ui-line-strong bg-ui-canvas px-1.5 font-mono text-caption text-ui-ink ${className ?? ''}`}>
      {/* `aria-label` dilarang pada <kbd>; nama dieja lewat teks tersembunyi, simbol visual disembunyikan dari pembaca layar. */}
      {decorative ? null : <span className="sr-only">{spoken}</span>}
      {parts.map((k, i) => (
        <span key={`${k}-${i}`} aria-hidden="true">
          {table[k] ?? k}
        </span>
      ))}
    </kbd>
  );
}
