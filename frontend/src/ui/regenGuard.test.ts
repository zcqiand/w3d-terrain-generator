import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createDebouncer, createGenerationGuard } from './regenGuard';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createDebouncer', () => {
  it('300ms 内连续触发只发末次（fire 读到的是末次触发时的最新状态）', () => {
    let latest = 0;
    const firedAt: number[] = [];
    const debouncer = createDebouncer(300, () => firedAt.push(latest));

    latest = 1;
    debouncer.trigger();
    vi.advanceTimersByTime(100);
    latest = 2;
    debouncer.trigger();
    vi.advanceTimersByTime(100);
    latest = 3;
    debouncer.trigger();

    vi.advanceTimersByTime(299);
    expect(firedAt).toEqual([]); // 距末次触发 299ms：还未到点

    vi.advanceTimersByTime(1);
    expect(firedAt).toEqual([3]); // 只发末次，且读到末次状态
  });

  it('末次触发重置计时器：距首次触发超 300ms 但距末次不足 300ms 不发', () => {
    let fires = 0;
    const debouncer = createDebouncer(300, () => {
      fires += 1;
    });

    debouncer.trigger();
    vi.advanceTimersByTime(299);
    debouncer.trigger(); // 重置：计时器从此刻重新数 300ms
    vi.advanceTimersByTime(299);
    expect(fires).toBe(0);

    vi.advanceTimersByTime(1);
    expect(fires).toBe(1);
  });

  it('cancel 后不再触发', () => {
    let fires = 0;
    const debouncer = createDebouncer(300, () => {
      fires += 1;
    });

    debouncer.trigger();
    debouncer.cancel();
    vi.advanceTimersByTime(1000);
    expect(fires).toBe(0);
  });
});

// M3 指纹配套：terrainClient 把 abort 归一成 TerrainError('NETWORK')，与真断链在
// 错误层不可区分——stale 判定只能靠世代序号，绝不许靠捕获错误类型。
describe('createGenerationGuard', () => {
  it('begin 使先前世代失效，isCurrent 只认最新世代', () => {
    const guard = createGenerationGuard();
    const first = guard.begin();
    expect(guard.isCurrent(first)).toBe(true);

    const second = guard.begin();
    expect(guard.isCurrent(first)).toBe(false); // 旧世代已被作废
    expect(guard.isCurrent(second)).toBe(true);
    expect(second).toBe(first + 1);
  });

  it('晚到旧响应被序号丢弃：不写状态，新响应正常写', async () => {
    const guard = createGenerationGuard();
    const written: string[] = [];

    // 面板主循环同款形状：响应到达先验序号，非当前世代直接丢弃不写状态
    function applyResponse(myId: number, label: string): void {
      if (!guard.isCurrent(myId)) return; // 旧响应：静默丢弃
      written.push(label);
    }

    const first = guard.begin();
    const second = guard.begin(); // 用户二次触发，第一轮在途请求被作废

    applyResponse(first, '旧地形'); // 旧响应晚到
    applyResponse(second, '新地形');

    expect(written).toEqual(['新地形']);
  });
});
