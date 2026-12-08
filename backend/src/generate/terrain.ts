// 地形内核——seed + preset ⇒ 确定性 heightmap。
// 确定性硬契约：同 seed + 同 preset ⇒ 输出逐字节相同（双钉测试在 test/generate.test.ts）。
// 全程不触 Math.random / Date.now——随机性只经 makeRng(seed) 派生。

import { fbm2D, makeNoise2D } from './noise.js';
import { makeRng } from './rng.js';
import type { Preset } from '../presets.js';

export interface TerrainHeights {
  gridSize: number;
  /** 长 = gridSize² 的一维高度场（行优先），值归一 ∈ [0, 1] */
  heightmap: number[];
}

/** 基准频率：整个网格上最低频层约走 4 个噪声周期（山脉尺度） */
const BASE_FREQUENCY = 4;

/**
 * 生成确定性高度场。seed 换血全场换血；preset 决定网格尺寸与 octaves 层数。
 */
export function generateTerrainHeights(seed: number, preset: Preset): TerrainHeights {
  const { gridSize, octaves } = preset.params;
  if (!Number.isInteger(seed) || seed < 0) {
    throw new Error(`generateTerrainHeights seed must be a non-negative integer, got: ${String(seed)}`);
  }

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
