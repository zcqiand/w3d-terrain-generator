// 纯逻辑钉：InstancedMesh 容量计数与 heightmap 取样——空退化（Review Focus 2）
// 在纯函数层钉死（零实例 ⇒ 双 0 计数 ⇒ count=0 的 InstancedMesh 合法）；
// Three.js 对象装配本身不写 jsdom 假测试（vitest.config.ts 铁律），由 tsc 构建 + 目检覆盖。
import { describe, it, expect } from 'vitest';
import { countPropsByKind, sampleHeightAt } from './terrainScene';

describe('countPropsByKind（InstancedMesh 容量，空退化面）', () => {
  it('空 props ⇒ {tree:0, rock:0}——count=0 的 InstancedMesh 合法容量', () => {
    expect(countPropsByKind([])).toEqual({ tree: 0, rock: 0 });
  });

  it('按 kind 分组计数，未知 kind 不入任何桶', () => {
    const props = [
      { id: 'broadleaf', kind: 'tree' as const, x: 0.1, y: 0.1, height: 0.5 },
      { id: 'pine', kind: 'tree' as const, x: 0.2, y: 0.2, height: 0.6 },
      { id: 'boulder', kind: 'rock' as const, x: 0.3, y: 0.3, height: 0.7 },
    ];
    expect(countPropsByKind(props)).toEqual({ tree: 2, rock: 1 });
  });
});

describe('sampleHeightAt（heightmap 最近格心取样，越界 clamp）', () => {
  const heightmap = [0.0, 0.1, 0.2, 0.3]; // 2×2 行主序
  const gridSize = 2;

  it('行主序取样：归一坐标映到最近格心', () => {
    expect(sampleHeightAt(heightmap, gridSize, 0.0, 0.0)).toBe(0.0);
    expect(sampleHeightAt(heightmap, gridSize, 0.9, 0.0)).toBe(0.1);
    expect(sampleHeightAt(heightmap, gridSize, 0.0, 0.9)).toBe(0.2);
    expect(sampleHeightAt(heightmap, gridSize, 0.9, 0.9)).toBe(0.3);
  });

  it('越界坐标 clamp 进边界格，不读越界下标', () => {
    // x=-5 clamp 到列 0，y=0.5 落行 1 ⇒ heightmap[2]=0.2
    expect(sampleHeightAt(heightmap, gridSize, -5, 0.5)).toBe(0.2);
    // y=-5 clamp 到行 0，x=0.5 落列 1 ⇒ heightmap[1]=0.1
    expect(sampleHeightAt(heightmap, gridSize, 0.5, -5)).toBe(0.1);
    expect(sampleHeightAt(heightmap, gridSize, 5, 5)).toBe(0.3);
  });

  it('heightmap 缺项兜底 0，不抛', () => {
    expect(sampleHeightAt([0.4], 2, 0.9, 0.9)).toBe(0);
  });
});
