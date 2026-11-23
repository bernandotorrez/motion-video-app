import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { LLMScene, Scene, SceneElement, toLLMJsonSchema, type JsonSchema } from './index';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- fixture JSON dimutasi dinamis di tes
const fixture = (name: string): Doc =>
  JSON.parse(readFileSync(new URL(`../../../tests/fixtures/${name}`, import.meta.url), 'utf8'));

/** Adegan sinematik dalam bentuk keluaran LLM (tanpa id/storyboardId yang diisi sistem). */
const llmScene = (): Doc => {
  const scene = structuredClone(fixture('spec-v1-cinematic.json')['scenes'][0]);
  delete scene.id;
  delete scene.storyboardId;
  return scene;
};

/**
 * Menelusuri semua NODE SKEMA. Peta `properties`/`$defs` bukan skema (kuncinya nama properti, mis. sebuah
 * properti bernama "pattern"), jadi hanya nilainya yang ditelusuri.
 */
function* nodes(schema: unknown): Generator<JsonSchema> {
  if (Array.isArray(schema)) {
    for (const s of schema) yield* nodes(s);
  } else if (typeof schema === 'object' && schema !== null) {
    yield schema as JsonSchema;
    for (const [key, value] of Object.entries(schema)) {
      if ((key === 'properties' || key === '$defs') && typeof value === 'object' && value !== null) {
        for (const child of Object.values(value)) yield* nodes(child);
      } else if (key !== 'enum' && key !== 'required') {
        yield* nodes(value);
      }
    }
  }
}

function hasCycle(defs: Record<string, unknown>): boolean {
  const refs = (n: unknown): string[] => [...nodes(n)].flatMap((x) => (typeof x['$ref'] === 'string' ? [x['$ref'].split('/').pop()!] : []));
  const state = new Map<string, 1 | 2>();
  const visit = (name: string): boolean => {
    if (state.get(name) === 2) return false;
    if (state.get(name) === 1) return true;
    state.set(name, 1);
    for (const r of refs(defs[name])) if (r in defs && visit(r)) return true;
    state.set(name, 2);
    return false;
  };
  return Object.keys(defs).some(visit);
}

describe('toLLMJsonSchema', () => {
  it('menolak skema rekursif (SceneElement) agar tidak sampai ke penyedia', () => {
    expect(() => toLLMJsonSchema(SceneElement, 'anthropic')).toThrow();
  });

  describe('anthropic', () => {
    const schema = toLLMJsonSchema(LLMScene, 'anthropic');
    const all = [...nodes(schema)];

    it('tanpa kata kunci yang tidak didukung structured outputs', () => {
      const forbidden = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength', 'maxLength', 'pattern', 'minItems', 'maxItems', 'uniqueItems', 'propertyNames', '$schema', 'oneOf', 'prefixItems'];
      for (const n of all) {
        for (const key of forbidden) expect(n, key).not.toHaveProperty(key);
        if ('items' in n) expect(typeof n['items']).not.toBe('boolean');
        if ('type' in n) expect(Array.isArray(n['type'])).toBe(false);
      }
    });

    it('setiap objek ber-properti memiliki additionalProperties:false dan tak ada additionalProperties lain', () => {
      const objects = all.filter((n) => n['type'] === 'object' && n['properties'] !== undefined);
      expect(objects.length).toBeGreaterThan(50);
      for (const o of objects) expect(o['additionalProperties']).toBe(false);
      for (const n of all) if ('additionalProperties' in n) expect(n['additionalProperties']).toBe(false);
    });

    it('tidak ada siklus $ref (non-rekursif) dan memakai $defs untuk menghemat ukuran', () => {
      const defs = (schema['$defs'] ?? {}) as Record<string, unknown>;
      expect(Object.keys(defs).length).toBeGreaterThan(5);
      expect(hasCycle(defs)).toBe(false);
    });

    it('constraint yang dibuang dipindah ke description (model tetap tahu batasnya)', () => {
      const text = JSON.stringify(schema);
      expect(text).toContain('nilai 0–1');
    });

    it('ukuran skema tercatat dan dijaga agar tidak membengkak diam-diam', () => {
      const kb = JSON.stringify(schema).length / 1024;
      console.info(`[jsonSchema] anthropic LLMScene: ${kb.toFixed(1)} KB, ${all.length} node`);
      expect(kb).toBeLessThan(160);
    });

    it('data nyata lolos skema hasil ekspor (skema tidak menolak data valid)', () => {
      const ajv = new Ajv2020({ strict: false, validateFormats: false, allErrors: true });
      const validate = ajv.compile(schema);
      const ok = validate(llmScene());
      expect(ok, JSON.stringify(validate.errors?.slice(0, 3))).toBe(true);
    });

    it('data yang salah ditolak skema (enum, properti liar, tipe)', () => {
      const ajv = new Ajv2020({ strict: false, validateFormats: false });
      const validate = ajv.compile(schema);
      const badEnum = llmScene();
      badEnum['elements'][1].enter.preset = 'meledak';
      const extra = llmScene();
      extra['elements'][4].warna = 'merah';
      const wrongType = llmScene();
      wrongType['durationInFrames'] = 'lama';
      for (const bad of [badEnum, extra, wrongType]) expect(validate(bad)).toBe(false);
    });
  });

  describe('google (responseJsonSchema)', () => {
    const schema = toLLMJsonSchema(LLMScene, 'google');
    const all = [...nodes(schema)];

    it('memakai $defs/$ref (bukan inline) dan tanpa kata kunci berisiko', () => {
      expect(Object.keys((schema['$defs'] ?? {}) as object).length).toBeGreaterThan(5);
      for (const n of all) for (const key of ['pattern', 'minimum', 'maximum', 'minItems', 'maxItems', '$schema', 'propertyNames']) expect(n, key).not.toHaveProperty(key);
    });

    it('ukuran tetap kecil: inline pernah 425 KB (terlalu besar untuk Gemini)', () => {
      const kb = JSON.stringify(schema).length / 1024;
      console.info(`[jsonSchema] google LLMScene: ${kb.toFixed(1)} KB (dengan $ref)`);
      expect(kb).toBeLessThan(160);
    });

    it('data nyata lolos skema hasil ekspor', () => {
      const validate = new Ajv2020({ strict: false, validateFormats: false }).compile(schema);
      expect(validate(llmScene())).toBe(true);
    });
  });
});

describe('LLMScene', () => {
  it('menerima adegan tanpa id/storyboardId dan menolak yang masih membawanya (diisi sistem)', () => {
    expect(LLMScene.safeParse(llmScene()).success).toBe(true);
    const withId = { ...llmScene(), id: 's1' };
    expect(LLMScene.safeParse(withId).success).toBe(false);
  });

  it('adegan lengkap tetap valid di skema penuh (Scene) dan grup 1 tingkat valid di LLMScene', () => {
    expect(Scene.safeParse(fixture('spec-v1-cinematic.json')['scenes'][0]).success).toBe(true);
    const s = llmScene();
    s['elements'].push({ id: 'g', type: 'group', name: 'Grup', from: 0, transform: { x: 0, y: 0 }, children: [s['elements'][0]] });
    expect(LLMScene.safeParse(s).success).toBe(true);
    const nested = llmScene();
    nested['elements'].push({ id: 'g', type: 'group', name: 'Grup', from: 0, transform: { x: 0, y: 0 }, children: [{ id: 'g2', type: 'group', name: 'Dalam', from: 0, transform: { x: 0, y: 0 }, children: [] }] });
    expect(LLMScene.safeParse(nested).success).toBe(false); // grup dalam grup tidak diminta dari LLM
  });
});
