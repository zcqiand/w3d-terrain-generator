// value-noise 2D——自实现（零三方噪声库，version-lock 纪律）。
// 格点哈希（整数坐标 + seed）出每格一个随机值，格间 smoothstep 插值：
// 场对位置纯函数（同坐标必同值），对 seed 敏感（换 seed 全场换血）。
// 全程不触 Math.random / Date.now——随机性只来自格点哈希。

/** 整数三元组 → [0, 1)：32 位混合哈希（ Murmur3 finalizer 风格，跨平台逐位一致） */
function latticeHash(ix: number, iy: number, seed: number): number {
  let h = (ix | 0) ^ Math.imul(iy | 0, 0x27d4eb2d) ^ Math.imul(seed | 0, 0x165667b1);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export type Noise2D = (x: number, y: number) => number;

/**
 * 构造一个以 seed 为血缘的 value-noise 场。
 * 返回 (x, y) => [0, 1)：位置纯函数——同 seed 同坐标必同值；
 * 非整数坐标落在格点之间，由四角值 smoothstep 插出。
 */
export function makeNoise2D(seed: number): Noise2D {
  return (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smoothstep(x - ix);
    const fy = smoothstep(y - iy);

    const v00 = latticeHash(ix, iy, seed);
    const v10 = latticeHash(ix + 1, iy, seed);
    const v01 = latticeHash(ix, iy + 1, seed);
    const v11 = latticeHash(ix + 1, iy + 1, seed);

    const top = v00 + (v10 - v00) * fx;
    const bottom = v01 + (v11 - v01) * fx;
    return top + (bottom - top) * fy;
  };
}

/**
 * fBm（分形布朗运动）：octaves 层 value-noise 叠加，
 * 每层频率翻倍 / 振幅减半，按总振幅归一回 [0, 1]。
 * offsetX/offsetY 由调用方从 seed 派生一次后传入——叠加本体是位置纯函数。
 */
export function fbm2D(
  noise: Noise2D,
  offsetX: number,
  offsetY: number,
  x: number,
  y: number,
  octaves: number,
): number {
  let amplitude = 1;
  let frequency = 1;
  let total = 0;
  let totalAmplitude = 0;
  for (let o = 0; o < octaves; o++) {
    total += noise(x * frequency + offsetX, y * frequency + offsetY) * amplitude;
    totalAmplitude += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return total / totalAmplitude;
}
