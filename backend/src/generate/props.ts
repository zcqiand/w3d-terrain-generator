// props 散布内核——带种泊松圆盘采样（dart throwing + 空间哈希加速）。
// 确定性硬契约：随机性只来自 makeRng(seed)，全程不触 Math.random / Date.now。
// 规则过滤（全确定性）：高程规则——水下（≤ waterLevel）不生 prop；
// 坡度规则——树类在峭壁（相邻格高差超阈值）不生。
// 空档退化：全场低于水位 ⇒ 没有候选通过过滤 ⇒ 返回空数组，不 throw。

import { makeRng } from './rng.js';
import { sampleHeight, type TerrainHeights } from './terrain.js';
import type { Preset, PropKind } from '../presets.js';

export interface TerrainProp {
  /** 所属 propType id（如 'broadleaf'），前端按此分组取色/取几何 */
  id: string;
  kind: PropKind;
  /** 网格归一坐标 ∈ [0, 1) */
  x: number;
  y: number;
  /** 落点高程 ∈ [0, 1]（heightmap 取样） */
  height: number;
}

/** density = 1 时单类 propType 的目标数量（temperate broadleaf 0.45 → 112 株） */
const DENSITY_SCALE = 250;
/** 每个待放点的候选尝试预算（dart throwing 失败重抽上限） */
const ATTEMPTS_PER_POINT = 40;
/** 树类陡坡禁生阈值：落点格与四邻的最大高差（归一单位）超过视为峭壁 */
const TREE_SLOPE_REJECT = 0.06;

const NEIGHBOR_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/** 落点格与其四邻格的最大高差（归一单位），作坡度代理 */
function cellSlope(heights: TerrainHeights, x: number, y: number): number {
  const g = heights.gridSize;
  const cx = Math.min(g - 1, Math.max(0, Math.floor(x * g)));
  const cy = Math.min(g - 1, Math.max(0, Math.floor(y * g)));
  const center = sampleHeight(heights, x, y);
  let maxDelta = 0;
  for (const [dx, dy] of NEIGHBOR_OFFSETS) {
    const nx = cx + dx;
    const ny = cy + dy;
    if (nx < 0 || nx >= g || ny < 0 || ny >= g) continue;
    const neighbor = heights.heightmap[ny * g + nx];
    if (neighbor === undefined) continue;
    const delta = Math.abs(neighbor - center);
    if (delta > maxDelta) maxDelta = delta;
  }
  return maxDelta;
}

export function scatterProps(seed: number, preset: Preset, heights: TerrainHeights): TerrainProp[] {
  const { waterLevel, minSpacing, propTypes } = preset.params;
  const rng = makeRng(seed);

  const props: TerrainProp[] = [];
  // 空间哈希：桶边长 = minSpacing，成对距离检查只走 3×3 邻桶（泊松间距 O(1) 判定）
  const buckets = new Map<string, TerrainProp[]>();
  const bucketKey = (x: number, y: number): string =>
    `${Math.floor(x / minSpacing)},${Math.floor(y / minSpacing)}`;

  const tooClose = (x: number, y: number): boolean => {
    const bx = Math.floor(x / minSpacing);
    const by = Math.floor(y / minSpacing);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cell = buckets.get(`${bx + dx},${by + dy}`);
        if (!cell) continue;
        for (const p of cell) {
          if (Math.hypot(p.x - x, p.y - y) < minSpacing) return true;
        }
      }
    }
    return false;
  };

  for (const propType of propTypes) {
    const target = Math.round(propType.density * DENSITY_SCALE);
    let placed = 0;
    let attempts = target * ATTEMPTS_PER_POINT;
    while (placed < target && attempts > 0) {
      attempts--;
      const x = rng();
      const y = rng();
      const height = sampleHeight(heights, x, y);
      if (height <= waterLevel) continue; // 高程规则：水下无 prop
      if (propType.kind === 'tree' && cellSlope(heights, x, y) > TREE_SLOPE_REJECT) continue;
      if (tooClose(x, y)) continue;
      const prop: TerrainProp = { id: propType.id, kind: propType.kind, x, y, height };
      props.push(prop);
      const key = bucketKey(x, y);
      const cell = buckets.get(key);
      if (cell) {
        cell.push(prop);
      } else {
        buckets.set(key, [prop]);
      }
      placed++;
    }
  }
  return props;
}
