import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/generate/rng.js';
import { generateTerrain, generateTerrainHeights } from '../src/generate/terrain.js';
import { scatterProps, type TerrainProp } from '../src/generate/props.js';
import { planPatrol } from '../src/generate/path.js';
import { loadPresets, type Preset } from '../src/presets.js';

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
const desert = presets['preset-desert'];
if (!desert) {
  throw new Error('preset-desert missing from data/presets.json');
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

describe('scatterProps（泊松散布，Review Focus 2 空档）', () => {
  const heights = generateTerrainHeights(7, desert);

  it('同 seed 两次调用输出深等（确定性钉）', () => {
    const first = scatterProps(7, desert, heights);
    const second = scatterProps(7, desert, heights);
    expect(second).toEqual(first);
  });

  it('每 prop 的 id ∈ preset propTypes id 集且 kind 与该 propType 一致', () => {
    const kindById = new Map(desert.params.propTypes.map((t) => [t.id, t.kind]));
    const props = scatterProps(7, desert, heights);
    expect(props.length).toBeGreaterThan(0);
    for (const prop of props) {
      expect(kindById.has(prop.id)).toBe(true);
      expect(prop.kind).toBe(kindById.get(prop.id));
    }
  });

  it('坐标归一 [0, 1) 且 height ∈ [0, 1]', () => {
    for (const prop of scatterProps(7, desert, heights)) {
      expect(prop.x).toBeGreaterThanOrEqual(0);
      expect(prop.x).toBeLessThan(1);
      expect(prop.y).toBeGreaterThanOrEqual(0);
      expect(prop.y).toBeLessThan(1);
      expect(prop.height).toBeGreaterThanOrEqual(0);
      expect(prop.height).toBeLessThanOrEqual(1);
    }
  });

  it('任意两 prop 间距 ≥ preset.minSpacing（desert 0.04，网格归一单位）', () => {
    const props = scatterProps(7, desert, heights);
    const minSpacing = desert.params.minSpacing;
    for (let i = 0; i < props.length; i++) {
      for (let j = i + 1; j < props.length; j++) {
        const a = props[i];
        if (!a) continue;
        const b = props[j];
        if (!b) continue;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(minSpacing);
      }
    }
  });

  it('空档退化：全高度场不高于水位 → 返回空数组不 throw', () => {
    // 人为构造边界输入：fixture 预设把水位钉到合法上界 1——heightmap ∈ [0,1] 恒 ≤ 水位 ⇒ 零陆地
    const flooded: Preset = { ...desert, params: { ...desert.params, waterLevel: 1 } };
    let result: TerrainProp[] = [];
    expect(() => {
      result = scatterProps(7, flooded, heights);
    }).not.toThrow();
    expect(result).toEqual([]);
  });
});

describe('planPatrol（巡检路径闭环）', () => {
  const heights = generateTerrainHeights(7, desert);
  const props = scatterProps(7, desert, heights);

  it('输出 ≥3 点', () => {
    expect(planPatrol(7, desert, heights, props).length).toBeGreaterThanOrEqual(3);
  });

  it('首点深等尾点（闭环）', () => {
    const path = planPatrol(7, desert, heights, props);
    expect(path[path.length - 1]).toEqual(path[0]);
  });

  it('同 seed 两次调用输出深等（确定性钉）', () => {
    const a = planPatrol(7, desert, heights, props);
    const b = planPatrol(7, desert, heights, props);
    expect(b).toEqual(a);
  });

  it('空档退化：全水世界 + 空 props → 路径形状完整仍闭环', () => {
    // fixture 预设水位钉合法上界 1 ⇒ 零陆地；props 空数组走 rng 补池
    const flooded: Preset = { ...desert, params: { ...desert.params, waterLevel: 1 } };
    const path = planPatrol(7, flooded, heights, []);
    expect(path.length).toBeGreaterThanOrEqual(3);
    expect(path[path.length - 1]).toEqual(path[0]);
  });
});

describe('generateTerrain（TerrainDocument 总装）', () => {
  it('五键形状完整（Task 6 路由消费的确切形状）', () => {
    const doc = generateTerrain(42, temperate);
    expect(Object.keys(doc).sort()).toEqual(['gridSize', 'heightmap', 'path', 'props', 'seed']);
    expect(doc.seed).toBe(42);
    expect(doc.gridSize).toBe(temperate.params.gridSize);
    expect(doc.heightmap).toHaveLength(temperate.params.gridSize ** 2);
    expect(Array.isArray(doc.props)).toBe(true);
    expect(Array.isArray(doc.path)).toBe(true);
    const path = doc.path;
    expect(path.length).toBeGreaterThanOrEqual(3);
    expect(path[path.length - 1]).toEqual(path[0]);
  });

  it('端到端确定性：同 seed 同 preset 两次总装输出深等', () => {
    expect(generateTerrain(42, temperate)).toEqual(generateTerrain(42, temperate));
  });
});
