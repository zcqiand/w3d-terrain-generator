// 重新生成护法纯函数（Review Focus 4 三层护法中的两层）：
//   ① createDebouncer —— 300ms 防抖，连续触发只发末次；
//   ② createGenerationGuard —— 世代序号，晚到旧响应按 `current !== myId` 丢弃。
// 第三层（AbortController）带副作用留在 main.ts 编排层，此处不碰 fetch。
// 两件都是纯逻辑零三方依赖：不触 Math.random / Date.now / DOM，vitest node 环境可测。

export interface Debouncer {
  /** 触发一次：重置计时器，静默 delayMs 后发末次 fire。 */
  trigger(): void;
  /** 取消挂起中的 fire（不再触发）。 */
  cancel(): void;
}

/** 固定延时防抖器：每次 trigger 清掉旧计时器重数 delayMs，只有末次触发兑现 fire。 */
export function createDebouncer(delayMs: number, fire: () => void): Debouncer {
  let handle: ReturnType<typeof setTimeout> | null = null;
  return {
    trigger(): void {
      if (handle !== null) clearTimeout(handle);
      handle = setTimeout(() => {
        handle = null;
        fire();
      }, delayMs);
    },
    cancel(): void {
      if (handle !== null) {
        clearTimeout(handle);
        handle = null;
      }
    },
  };
}

export interface GenerationGuard {
  /** 开启新世代：作废所有先前世代的响应资格，返回本次世代号。 */
  begin(): number;
  /** 该世代号是否仍是当前世代（false = 晚到的旧响应，调用方必须丢弃且不写状态）。 */
  isCurrent(id: number): boolean;
}

/**
 * 世代序号守卫：请求发出前 begin() 领号，响应（成功或失败）到达时先
 * isCurrent(myId) 验号——非当前世代一律静默丢弃。判定只看序号，不看错误类型
 * （terrainClient 把 abort 归一成 TerrainError('NETWORK')，与真断链在错误层
 * 不可区分——review M3 指纹，catch TerrainError 判 staleness 是禁止姿势）。
 */
export function createGenerationGuard(): GenerationGuard {
  let current = 0;
  return {
    begin(): number {
      current += 1;
      return current;
    },
    isCurrent(id: number): boolean {
      return id === current;
    },
  };
}
