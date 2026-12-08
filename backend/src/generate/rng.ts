// seeded PRNG——mulberry32（自实现，零三方依赖，version-lock 纪律）。
// 确定性硬契约：内核里唯一随机源，禁 Math.random / Date.now。
// 32 位整数运算（Math.imul）保证跨平台逐位一致，输出均匀落在 [0, 1)。

export type Rng = () => number;

export function makeRng(seed: number): Rng {
  if (!Number.isInteger(seed) || seed < 0) {
    throw new Error(`makeRng seed must be a non-negative integer, got: ${String(seed)}`);
  }
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + (Math.imul(t ^ (t >>> 7), t | 61) | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
