import { kidsCartoon } from '../../prompts/__fixtures__/kidsCartoon';
import type { PlanInput, PlanOutputData } from '../plan';

/** Kasus uji Stage PLAN: brief anak SD 30 detik, kids-cartoon 9:16. Fixture sintetis di tests/fixtures/ai/anthropic/plan. */
export const PLAN_INPUT: PlanInput = {
  brief: 'Jelaskan kenapa langit berwarna biru untuk anak SD',
  durationSec: 30,
  canvas: { width: 1080, height: 1920, fps: 30, aspect: '9:16' },
  audience: 'anak SD',
  language: 'id',
  theme: kidsCartoon,
};

export const PLAN_RESPONSE: PlanOutputData = {
  title: 'Kenapa Langit Biru?',
  logline: 'Beruang kecil mencari tahu rahasia warna langit bersama sinar matahari.',
  musicMood: 'cheerful',
  voiceStyle: 'warm, curious, child-friendly',
  scenes: [
    { title: 'Pertanyaan besar', narration: 'Pernahkah kamu bertanya, kenapa langit itu berwarna biru?', onScreenText: 'Kenapa langit biru?', visualIntent: 'Bear mascot looks up at a huge bright blue sky with puffy clouds, question mark pops above its head.', layoutHint: 'title', targetDurationSec: 4 },
    { title: 'Cahaya itu putih', narration: 'Cahaya matahari terlihat putih, tetapi sebenarnya terdiri dari banyak warna.', onScreenText: 'Putih = banyak warna', visualIntent: 'A smiling sun sends a white beam into a glass prism that splits it into a rainbow.', layoutHint: 'diagram', targetDurationSec: 5 },
    { title: 'Biru paling terpencar', narration: 'Saat cahaya masuk ke udara, warna biru terpencar paling banyak ke segala arah.', onScreenText: 'Biru terpencar!', visualIntent: 'Blue dots bounce off tiny air bubbles in every direction while red dots pass straight through.', layoutHint: 'split', targetDurationSec: 5 },
    { title: 'Langit jadi biru', narration: 'Karena itu, ke mana pun kita memandang, langit tampak biru cerah.', onScreenText: 'Langit pun biru', visualIntent: 'The whole backdrop turns bright blue as the bear spreads its arms and cheers.', layoutHint: 'character', targetDurationSec: 5 },
    { title: 'Senja jingga', narration: 'Saat senja, cahaya menempuh jalan lebih jauh, sehingga langit menjadi jingga.', onScreenText: 'Senja = jingga', visualIntent: 'Sun sinks toward the horizon, the sky gradient fades from blue to orange and pink.', layoutHint: 'fullscreen-visual', targetDurationSec: 6 },
    { title: 'Sampai jumpa', narration: 'Jadi langit biru karena cahaya matahari yang terpencar. Seru, kan?', onScreenText: 'Seru, kan?', visualIntent: 'Bear waves goodbye with a rainbow behind it, confetti sparkles around.', layoutHint: 'quote', targetDurationSec: 5 },
  ],
};
