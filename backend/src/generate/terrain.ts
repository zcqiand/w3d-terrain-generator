// 地形内核——seed + preset ⇒ 确定性 heightmap。
// 确定性硬契约：同 seed + 同 preset ⇒ 输出逐字节相同（双钉测试在 test/generate.test.ts）。
// 全程不触 Math.random / Date.now——随机性只经 makeRng(seed) 派生。

import { fbm2D, makeNoise2D } from './noise.js';
import { makeRng } from './rng.js';
import { scatterProps, type TerrainProp } from './props.js';
import { planPatrol, type Waypoint } from './path.js';
import type { Preset } from '../presets.js';

export interface TerrainHeights {
  gridSize: number;
  /** 长 = gridSize² 的一维高度场（行优先），值归一 ∈ [0, 1] */
  heightmap: number[];
}

/** TerrainDocument——Task 6 `POST /api/terrain` 路由消费的确切返回形状 */
export interface TerrainDocument {
  seed: number;
  gridSize: number;
  heightmap: number[];
  props: TerrainProp[];
  path: Waypoint[];
}

/** 基准频率：整个网格上最低频层约走 4 个噪声周期（山脉尺度） */
const BASE_FREQUENCY = 4;

/**
 * 生成确定性高度场。seed 换血全场换血；preset 决定网格尺寸与 octaves 层数。
 */
export function generateTerrainHeights(seed: number, preset: Preset): TerrainHeights {
  const { gridSize, octaves } = preset.params;

  const noise = makeNoise2D(seed);
  const rng = makeRng(seed);
  // 相位偏移从 seed 派生一次（不是逐像素抽），整场保持位置纯
  const offsetX = rng() * 1024;
  const offsetY = rng() * 1024;
  const heightmap: number[] = new Array(gridSize * gridSize);
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const nx = (x / gridSize) * BASE_FREQUENCY;
      const ny = (y / gridSize) * BASE_FREQUENCY;
      heightmap[y * gridSize + x] = fbm2D(noise, offsetX, offsetY, nx, ny, octaves);
    }
  }
  return { gridSize, heightmap };
}

/**
 * 归一坐标 → heightmap 取样（最近格心）。坐标恒 ∈ [0, 1)，clamp 仅为取整边界守卫。
 */
export function sampleHeight(heights: TerrainHeights, x: number, y: number): number {
  const g = heights.gridSize;
  const cx = Math.min(g - 1, Math.max(0, Math.floor(x * g)));
  const cy = Math.min(g - 1, Math.max(0, Math.floor(y * g)));
  const value = heights.heightmap[cy * g + cx];
  if (value === undefined) {
    // 不可达分支：坐标已 clamp 进 [0, g-1]——宁 throw 不静默兜底
    throw new Error(`sampleHeight: index out of range (x=${String(x)}, y=${String(y)})`);
  }
  return value;
}

/**
 * 总装：seed + preset ⇒ TerrainDocument。三内核各自从 seed 派生随机性，
 * 同 seed + 同 preset ⇒ 文档逐字节相同（端到端确定性双钉在 test/generate.test.ts）。
 */
export function generateTerrain(seed: number, preset: Preset): TerrainDocument {
  const heights = generateTerrainHeights(seed, preset);
  const props = scatterProps(seed, preset, heights);
  const path = planPatrol(seed, preset, heights, props);
  return { seed, gridSize: heights.gridSize, heightmap: heights.heightmap, props, path };
}
