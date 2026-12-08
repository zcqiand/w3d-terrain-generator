// 巡检路径内核——高程成本贪心最近邻闭环。
// 确定性硬契约：候选池抽样与起点选择全经 makeRng(seed)，全程不触 Math.random / Date.now。
// 闭环契约：航点序 + 复制首点收尾 ⇒ 首点深等尾点，长度 = 航点数 + 1 ≥ 4（结构性 ≥3 保证）。

import { makeRng } from './rng.js';
import { sampleHeight, type TerrainHeights } from './terrain.js';
import type { TerrainProp } from './props.js';
import type { Preset } from '../presets.js';

export interface Waypoint {
  /** 网格归一坐标 ∈ [0, 1) */
  x: number;
  y: number;
}

/** 巡检航点数（闭环前） */
const WAYPOINT_COUNT = 8;
/** prop 跨步抽样的目标池上限 + rng 补池候选数 */
const CANDIDATE_POOL = 24;
/** 高程差成本权重（距离成本权重 = 1）——贪心偏好等高走，不硬爬坡 */
const ELEVATION_COST_WEIGHT = 2;

export function planPatrol(
  seed: number,
  preset: Preset,
  heights: TerrainHeights,
  props: readonly TerrainProp[],
): Waypoint[] {
  const rng = makeRng(seed);
  const { waterLevel } = preset.params;

  // 候选池：prop 均匀跨步抽样（巡检对象覆盖全域）+ rng 采样补池
  const pool: Waypoint[] = [];
  const stride = Math.max(1, Math.ceil(props.length / CANDIDATE_POOL));
  props.forEach((prop, i) => {
    if (i % stride === 0) pool.push({ x: prop.x, y: prop.y });
  });
  const sampled: Waypoint[] = [];
  for (let i = 0; i < CANDIDATE_POOL; i++) {
    sampled.push({ x: rng(), y: rng() });
  }
  // 陆地点优先（水下巡检无意义）；全水下退化时保留原样，池恒非空
  const land = sampled.filter((c) => sampleHeight(heights, c.x, c.y) > waterLevel);
  pool.push(...(land.length > 0 ? land : sampled));

  // 贪心最近邻：起点由 seed 抽定，每步取「距离 + 高程差惩罚」最小的未访候选
  const startIndex = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  const start = pool[startIndex];
  if (!start) {
    // 不可达分支：pool ≥ CANDIDATE_POOL 恒非空
    throw new Error('planPatrol: candidate pool is empty');
  }
  const firstPoint: Waypoint = { ...start };
  const chosen: Waypoint[] = [firstPoint];
  const used = new Set<number>([startIndex]);
  const target = Math.min(WAYPOINT_COUNT, pool.length);
  let current = start;
  while (chosen.length < target) {
    let bestIndex = -1;
    let bestCost = Number.POSITIVE_INFINITY;
    for (let i = 0; i < pool.length; i++) {
      if (used.has(i)) continue;
      const candidate = pool[i];
      if (!candidate) continue;
      const rise = Math.abs(
        sampleHeight(heights, current.x, current.y) - sampleHeight(heights, candidate.x, candidate.y),
      );
      const cost =
        Math.hypot(candidate.x - current.x, candidate.y - current.y) + ELEVATION_COST_WEIGHT * rise;
      if (cost < bestCost) {
        bestCost = cost;
        bestIndex = i;
      }
    }
    if (bestIndex < 0) break; // 不可达分支：pool 非空 ⇒ 恒有未访候选
    used.add(bestIndex);
    const next = pool[bestIndex];
    if (!next) break;
    current = next;
    chosen.push({ ...current });
  }

  // 闭环：复制首点收尾——「首点深等尾点」由结构保证
  chosen.push({ ...firstPoint });
  return chosen;
}
