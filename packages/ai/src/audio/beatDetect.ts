import type { ProjectDocumentData } from '@gerak/scene-spec';

export interface BeatMapResult {
  bpm: number;
  beats: number[];
}

/** Mengekstrak sampel PCM mono ter-normalisasi (-1..1) dari buffer WAV 16-bit PCM. */
export function decodeWavPcmMono(wav: Buffer): { sampleRate: number; samples: Float32Array } {
  if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF') {
    return { sampleRate: 24_000, samples: new Float32Array(0) };
  }
  const channels = Math.max(1, wav.readUInt16LE(22));
  const sampleRate = Math.max(8000, wav.readUInt32LE(24));
  const bitsPerSample = wav.readUInt16LE(34);
  if (bitsPerSample !== 16) {
    return { sampleRate, samples: new Float32Array(0) };
  }

  // Cari chunk 'data' (toleran terhadap chunk metadata sebelum data).
  let offset = 12;
  let dataStart = 44;
  let dataSize = wav.length - 44;
  while (offset + 8 <= wav.length) {
    const id = wav.toString('ascii', offset, offset + 4);
    const sz = wav.readUInt32LE(offset + 4);
    if (id === 'data') {
      dataStart = offset + 8;
      dataSize = Math.min(sz, wav.length - dataStart);
      break;
    }
    offset += 8 + sz;
  }

  const frameBytes = channels * 2;
  const totalFrames = Math.floor(dataSize / frameBytes);
  const out = new Float32Array(totalFrames);
  for (let i = 0; i < totalFrames; i++) {
    let sum = 0;
    for (let ch = 0; ch < channels; ch++) {
      sum += wav.readInt16LE(dataStart + i * frameBytes + ch * 2) / 32768;
    }
    out[i] = sum / channels;
  }
  return { sampleRate, samples: out };
}

/**
 * Detektor ketukan (onset energy envelope + autokorelasi BPM) deterministik tanpa dependensi native (T-164).
 */
export function detectBeatsFromPcm(samples: Float32Array, sampleRate: number, fps = 30): BeatMapResult {
  if (samples.length < sampleRate / 2) {
    return { bpm: 120, beats: [] };
  }

  // Hitung energi RMS per jendela 10 ms (envelope laju 100 Hz).
  const hop = Math.max(1, Math.floor(sampleRate * 0.01));
  const envRate = sampleRate / hop;
  const nBins = Math.floor(samples.length / hop);
  const env = new Float32Array(nBins);
  for (let b = 0; b < nBins; b++) {
    let e = 0;
    const base = b * hop;
    for (let k = 0; k < hop; k++) {
      const s = samples[base + k] ?? 0;
      e += s * s;
    }
    env[b] = Math.sqrt(e / hop);
  }

  // Fluks kenaikan positif (onset).
  const onset = new Float32Array(nBins);
  for (let i = 1; i < nBins; i++) {
    onset[i] = Math.max(0, (env[i] ?? 0) - (env[i - 1] ?? 0) * 0.85);
  }

  // Autokorelasi di rentang 60..200 BPM untuk menentukan periode ketukan terbaik.
  const minLag = Math.max(2, Math.floor((60 / 200) * envRate));
  const maxLag = Math.min(nBins - 1, Math.ceil((60 / 60) * envRate));
  let bestLag = Math.round((60 / 120) * envRate);
  let bestCorr = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i < nBins - lag; i++) {
      corr += (onset[i] ?? 0) * (onset[i + lag] ?? 0);
    }
    const norm = corr / (nBins - lag);
    if (norm > bestCorr) {
      bestCorr = norm;
      bestLag = lag;
    }
  }

  let bpm = (60 * envRate) / bestLag;
  while (bpm < 75) bpm *= 2;
  while (bpm > 175) bpm /= 2;
  bpm = Number(bpm.toFixed(1));

  // Cari fase awal puncak onset terbaik di siklus pertama.
  const periodBins = (60 / bpm) * envRate;
  let bestPhase = 0;
  let bestPhaseScore = -1;
  const phaseLimit = Math.min(nBins, Math.ceil(periodBins));
  for (let p = 0; p < phaseLimit; p++) {
    let score = 0;
    for (let k = p; k < nBins; k += periodBins) {
      const idx = Math.round(k);
      if (idx < nBins) score += onset[idx] ?? 0;
    }
    if (score > bestPhaseScore) {
      bestPhaseScore = score;
      bestPhase = p;
    }
  }

  const beats: number[] = [];
  const beatStepSec = 60 / bpm;
  const totalSec = samples.length / sampleRate;
  const startSec = bestPhase / envRate;
  for (let t = startSec; t <= totalSec + 1e-6; t += beatStepSec) {
    const f = Math.round(t * fps);
    if (beats.length === 0 || f > beats[beats.length - 1]!) {
      beats.push(f);
    }
  }

  return { bpm: Math.min(300, Math.max(30, bpm)), beats };
}

export function detectBeatsFromWav(wav: Buffer, fps = 30): BeatMapResult {
  const { sampleRate, samples } = decodeWavPcmMono(wav);
  return detectBeatsFromPcm(samples, sampleRate, fps);
}

/** Memetakan akhir adegan ke frame ketukan musik terdekat agar potongan jatuh tepat di beat (±1 frame). */
export function snapScenesToBeats(doc: ProjectDocumentData, beatFrames: readonly number[], minDurationFrames = 30): void {
  if (beatFrames.length === 0 || doc.scenes.length === 0) return;
  let cursor = 0;
  for (let i = 0; i < doc.scenes.length - 1; i++) {
    const scene = doc.scenes[i]!;
    if (scene.durationLocked) {
      cursor += scene.durationInFrames;
      continue;
    }
    const targetEnd = cursor + scene.durationInFrames;
    let closest = targetEnd;
    let bestDist = Infinity;
    for (const b of beatFrames) {
      if (b - cursor < minDurationFrames) continue;
      const d = Math.abs(b - targetEnd);
      if (d < bestDist) {
        bestDist = d;
        closest = b;
      }
    }
    if (bestDist <= 18) {
      scene.durationInFrames = Math.max(minDurationFrames, closest - cursor);
    }
    cursor += scene.durationInFrames;
  }
}
