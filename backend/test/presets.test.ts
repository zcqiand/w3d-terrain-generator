import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadPresets } from '../src/presets.js';

// 预设真值 id（后续任务以此为准）——数据驱动铁律：内容全在 data/presets.json，
// TS 只持校验与类型；本文件既钉真值内容，也钉 loadPresets 的 fail-fast 校验面。

const REAL_PRESETS_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'data',
  'presets.json',
);

const EXPECTED_IDS = ['preset-desert', 'preset-temperate', 'preset-volcanic'];

function makeValidParams(): Record<string, unknown> {
  return {
    gridSize: 64,
    octaves: 5,
    waterLevel: 0.35,
    seedDefault: 42,
    minSpacing: 0.03,
    propTypes: [
      { id: 'broadleaf', kind: 'tree', density: 0.45 },
      { id: 'pine', kind: 'tree', density: 0.3 },
      { id: 'boulder', kind: 'rock', density: 0.08 },
    ],
    palette: ['#3f6d4e', '#4a7c3f', '#8b6f47'],
  };
}

function makeValidFileContent(): Array<Record<string, unknown>> {
  return [
    { id: 'preset-temperate', label: '温带森林', params: makeValidParams() },
    { id: 'preset-desert', label: '荒漠戈壁', params: makeValidParams() },
    { id: 'preset-volcanic', label: '火山群岛', params: makeValidParams() },
  ];
}

describe('loadPresets', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'w3d-presets-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function writeFixture(mutate?: (content: Array<Record<string, unknown>>) => void): string {
    const content = makeValidFileContent();
    mutate?.(content);
    const file = path.join(dir, 'presets.json');
    writeFileSync(file, JSON.stringify(content, null, 2), 'utf8');
    return file;
  }

  it('loads the real presets.json with exactly the three truth ids', () => {
    const presets = loadPresets(REAL_PRESETS_PATH);

    expect(Object.keys(presets).sort()).toEqual(EXPECTED_IDS);
  });

  it('real presets carry label and the full params key set', () => {
    const presets = loadPresets(REAL_PRESETS_PATH);

    for (const id of EXPECTED_IDS) {
      const preset = presets[id]!;
      expect(preset.id).toBe(id);
      expect(typeof preset.label).toBe('string');
      expect(preset.label.length).toBeGreaterThan(0);
      expect(Object.keys(preset.params).sort()).toEqual(
        ['gridSize', 'minSpacing', 'octaves', 'palette', 'propTypes', 'seedDefault', 'waterLevel'].sort(),
      );
    }
  });

  it('real presets keep every propTypes item a valid tree/rock entry', () => {
    const presets = loadPresets(REAL_PRESETS_PATH);

    for (const id of EXPECTED_IDS) {
      for (const prop of presets[id]!.params.propTypes) {
        expect(['tree', 'rock']).toContain(prop.kind);
        expect(prop.density).toBeGreaterThanOrEqual(0);
        expect(prop.density).toBeLessThanOrEqual(1);
      }
    }
  });

  it('rejects a file that is not valid JSON', () => {
    const file = path.join(dir, 'broken.json');
    writeFileSync(file, '{ not json', 'utf8');

    expect(() => loadPresets(file)).toThrow(/presets\.json invalid/);
  });

  it('rejects a non-array top level', () => {
    const file = path.join(dir, 'presets.json');
    writeFileSync(file, JSON.stringify({ nope: true }), 'utf8');

    expect(() => loadPresets(file)).toThrow(/presets\.json invalid: top level must be an array/);
  });

  it('throws on missing gridSize', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      const params = p.params as Record<string, unknown>;
      delete params.gridSize;
    });

    expect(() => loadPresets(file)).toThrow(/gridSize/);
  });

  it('throws on non-integer gridSize', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      (p.params as Record<string, unknown>).gridSize = 64.5;
    });

    expect(() => loadPresets(file)).toThrow(/gridSize/);
  });

  it('throws on gridSize below 32', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      (p.params as Record<string, unknown>).gridSize = 16;
    });

    expect(() => loadPresets(file)).toThrow(/gridSize/);
  });

  it('throws on octaves below 1', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      (p.params as Record<string, unknown>).octaves = 0;
    });

    expect(() => loadPresets(file)).toThrow(/octaves/);
  });

  it('throws on waterLevel out of 0-1', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      (p.params as Record<string, unknown>).waterLevel = 1.5;
    });

    expect(() => loadPresets(file)).toThrow(/waterLevel/);
  });

  it('throws on seedDefault not positive', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      (p.params as Record<string, unknown>).seedDefault = 0;
    });

    expect(() => loadPresets(file)).toThrow(/seedDefault/);
  });

  it('throws on minSpacing outside (0, 0.2)', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      (p.params as Record<string, unknown>).minSpacing = 0.2;
    });

    expect(() => loadPresets(file)).toThrow(/minSpacing/);
  });

  it('throws on propTypes item with density > 1', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      const props = (p.params as Record<string, unknown>).propTypes as Array<Record<string, unknown>>;
      props[0]!.density = 1.2;
    });

    expect(() => loadPresets(file)).toThrow(/density/);
  });

  it('throws on propTypes item with an unknown kind', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      const props = (p.params as Record<string, unknown>).propTypes as Array<Record<string, unknown>>;
      props[0]!.kind = 'bush';
    });

    expect(() => loadPresets(file)).toThrow(/kind/);
  });

  it('throws on empty propTypes', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      (p.params as Record<string, unknown>).propTypes = [];
    });

    expect(() => loadPresets(file)).toThrow(/propTypes/);
  });

  it('throws on a bad palette color value', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      (p.params as Record<string, unknown>).palette = ['#4a7c3f', 'green'];
    });

    expect(() => loadPresets(file)).toThrow(/palette/);
  });

  it('throws on empty palette', () => {
    const file = writeFixture((content) => {
      const p = content[0]!;
      (p.params as Record<string, unknown>).palette = [];
    });

    expect(() => loadPresets(file)).toThrow(/palette/);
  });

  it('throws on duplicate preset ids', () => {
    const content = makeValidFileContent();
    const list = [...content];
    list.push(content[0]!);
    const file = path.join(dir, 'dup.json');
    writeFileSync(file, JSON.stringify(list, null, 2), 'utf8');

    expect(() => loadPresets(file)).toThrow(/duplicate/);
  });
});

describe('real presets.json content pins', () => {
  it('labels match the truth values verbatim', () => {
    const raw = JSON.parse(readFileSync(REAL_PRESETS_PATH, 'utf8')) as Array<{
      id: string;
      label: string;
    }>;

    const byId = new Map(raw.map((p) => [p.id, p.label]));
    expect(byId.get('preset-temperate')).toBe('温带森林');
    expect(byId.get('preset-desert')).toBe('荒漠戈壁');
    expect(byId.get('preset-volcanic')).toBe('火山群岛');
  });

  it('presets follow the spec design intent ranges', () => {
    const raw = JSON.parse(readFileSync(REAL_PRESETS_PATH, 'utf8')) as Array<{
      id: string;
      params: { octaves: number; waterLevel: number };
    }>;

    const byId = new Map(raw.map((p) => [p.id, p.params]));
    // 温带：中等起伏、水位 0.35 附近
    expect(byId.get('preset-temperate')?.octaves).toBe(5);
    expect(byId.get('preset-temperate')?.waterLevel).toBeCloseTo(0.35, 5);
    // 荒漠：低起伏、几乎无水
    expect(byId.get('preset-desert')?.octaves).toBeLessThan(5);
    expect(byId.get('preset-desert')?.waterLevel).toBeLessThan(0.1);
    // 火山：高起伏锯齿、水位 0.2 附近
    expect(byId.get('preset-volcanic')?.octaves).toBeGreaterThan(5);
    expect(byId.get('preset-volcanic')?.waterLevel).toBeCloseTo(0.2, 5);
  });
});
