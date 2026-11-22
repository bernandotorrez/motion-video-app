import { buildRecipeScene, DEFAULT_RECIPE_THEME, makeContext, type RecipeId } from '@gerak/themes';
import { createEmptyProject, type LLMSceneData, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { kidsCartoon } from '../../prompts/__fixtures__/kidsCartoon';
import { toStoryboard } from '../plan';
import { PLAN_RESPONSE } from './planCase';

const prop = (id: string) => ({ libraryId: `kids/${id}` });

/** Proyek anak SD 9:16 dengan storyboard 6 adegan dari kasus PLAN; id adegan tetap supaya hash fixture stabil. */
export function animateProject(): ProjectDocumentData {
  const doc = createEmptyProject({ title: PLAN_RESPONSE.title, brief: 'Jelaskan kenapa langit berwarna biru untuk anak SD', aspect: '9:16', themeId: 'kids-cartoon', id: 'proj-animate', seed: 11, now: new Date('2026-11-22T00:00:00Z') });
  let n = 0;
  doc.storyboard = toStoryboard(PLAN_RESPONSE.scenes, () => `sb${++n}`).map((s) => ({ ...s, status: 'approved' as const }));
  return doc;
}

export const ANIMATE_THEME = kidsCartoon;

type Build = { recipe: RecipeId; slots: unknown };
/** Satu recipe per adegan storyboard (urutan sama dengan PLAN_RESPONSE). */
const BUILDS: Build[] = [
  { recipe: 'character-explain', slots: { character: prop('mascot-bear'), bubble: 'Kenapa langit ==biru==?', expression: 'curious', prop: prop('compass') } },
  { recipe: 'cutaway-diagram', slots: { title: 'Cahaya ==putih== itu', object: prop('globe'), labels: [{ text: 'Cahaya' }, { text: 'Prisma' }, { text: 'Pelangi' }] } },
  { recipe: 'versus-compare', slots: { title: 'Biru ==terpencar==', left: { label: 'Biru', hero: prop('balloon') }, right: { label: 'Merah', hero: prop('kite') } } },
  { recipe: 'hero-landscape-title', slots: { title: 'Langit pun ==biru==', subtitle: 'Cerah ke mana pun kita memandang', hero: prop('mascot-bear'), farLayer: prop('cloud-puff') } },
  { recipe: 'object-spotlight', slots: { title: 'Senja ==jingga==', hero: prop('sun-smile'), callouts: ['Cahaya menempuh jalan jauh'], backdrop: prop('sunny-bay') } },
  { recipe: 'outro-cta', slots: { cta: 'Seru, ==kan==?', hero: prop('rainbow') } },
];

/** Keluaran model yang valid untuk tiap adegan: adegan recipe tanpa kolom yang diisi sistem (id, storyboardId, generatedBy, validation). */
export function animateResponses(project: ProjectDocumentData = animateProject()): LLMSceneData[] {
  return project.storyboard.map((sb, i) => {
    const frames = Math.round(sb.targetDurationSec * project.settings.fps);
    const build = BUILDS[i]!;
    const ctx = makeContext({ aspect: '9:16', durationInFrames: frames, fps: project.settings.fps });
    const scene: SceneData = buildRecipeScene(build.recipe, build.slots as never, ctx, { id: 'x', storyboardId: sb.id, name: sb.title });
    const { id: _id, storyboardId: _sb, generatedBy: _g, validation: _v, ...llm } = scene;
    void _id; void _sb; void _g; void _v;
    // Kecocokan runtime dengan LLMScene (grup satu tingkat) dibuktikan oleh animate.test.ts, bukan tipe.
    return llm as unknown as LLMSceneData;
  });
}

/** Warna tema yang dipakai recipe (untuk kontras saat validasi). */
export const resolveAnimateColor = (token: string): string | undefined => (token.startsWith('$') ? DEFAULT_RECIPE_THEME.colors[token.slice(1)] : token);
