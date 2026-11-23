import { describe, expect, it } from 'vitest';
import { MUSIC_LIBRARY, SFX_LIBRARY, suggestMusicForMood, synthesizeMusicTrackWav, synthesizeSfxWav } from './library';

describe('CC0 Audio Library (T-105)', () => {
  it('menyediakan tepat 10 trek musik & 30 efek suara berlisensi CC0-1.0 dengan atribusi', () => {
    expect(MUSIC_LIBRARY).toHaveLength(10);
    expect(SFX_LIBRARY).toHaveLength(30);
    for (const m of MUSIC_LIBRARY) expect(m.license).toBe('CC0-1.0');
    for (const s of SFX_LIBRARY) expect(s.license).toBe('CC0-1.0');
  });

  it('menghasilkan WAV RIFF valid untuk musik & SFX serta memilih mood yang sesuai', () => {
    const picked = suggestMusicForMood('anak-anak ceria');
    expect(picked.id).toBe('anak-riang');

    const musicWav = synthesizeMusicTrackWav(MUSIC_LIBRARY[0]!.id)!;
    expect(musicWav.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(musicWav.length).toBeGreaterThan(100_000);

    const sfxWav = synthesizeSfxWav('whoosh-soft')!;
    expect(sfxWav.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(sfxWav.length).toBeGreaterThan(1_000);
  });
});
