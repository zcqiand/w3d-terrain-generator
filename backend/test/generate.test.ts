import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/generate/rng.js';
import { generateTerrainHeights } from '../src/generate/terrain.js';
import { loadPresets } from '../src/presets.js';

// 生成内核测试——确定性硬契约：同 seed + 同 preset ⇒ 输出逐字节相同。
// Math.random / Date.now 全程禁触（实现层约束，这里以「两次同 seed 深等」间接钉：
// 任何夹带的真随机源都无法通过两次调用深等断言）。

const REAL_PRESETS_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'data',
  'presets.json',
);

const presets = loadPresets(REAL_PRESETS_PATH);
const temperate = presets['preset-temperate'];
if (!temperate) {
  throw new Error('preset-temperate missing from data/presets.json');
}

describe('makeRng（seeded PRNG）', () => {
  it('同 seed 产出完全相同的序列', () => {
    const a = makeRng(42);
    const b = makeRng(42);
    const seqA = Array.from({ length: 128 }, () => a());
    const seqB = Array.from({ length: 128 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('不同 seed 序列必异', () => {
    const a = makeRng(42);
    const b = makeRng(43);
    const seqA = Array.from({ length: 128 }, () => a());
    const seqB = Array.from({ length: 128 }, () => b());
    expect(seqA).not.toEqual(seqB);
  });

  it('输出全部落在 [0, 1)', () => {
    const rng = makeRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('generateTerrainHeights（确定性双钉，Review Focus 1）', () => {
  it('钉一：同 seed 同 preset 两次调用输出深等', () => {
    const first = generateTerrainHeights(42, temperate);
    const second = generateTerrainHeights(42, temperate);
    expect(second).toEqual(first);
  });

  it('钉二：seed 42 与 seed 43 输出必异', () => {
    const a = generateTerrainHeights(42, temperate);
    const b = generateTerrainHeights(43, temperate);
    expect(b).not.toEqual(a);
  });

  it('heightmap 长度 = gridSize² 且每个值 ∈ [0, 1]', () => {
    const result = generateTerrainHeights(42, temperate);
    expect(result.gridSize).toBe(temperate.params.gridSize);
    expect(result.heightmap).toHaveLength(temperate.params.gridSize ** 2);
    for (const h of result.heightmap) {
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(1);
    }
  });

  it('heightmap 非退化平坦场（存在起伏）', () => {
    const { heightmap } = generateTerrainHeights(42, temperate);
    const min = Math.min(...heightmap);
    const max = Math.max(...heightmap);
    expect(max).toBeGreaterThan(min);
    expect(max - min).toBeGreaterThan(0.1);
  });
});
