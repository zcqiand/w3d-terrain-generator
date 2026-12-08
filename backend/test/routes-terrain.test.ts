import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildServer } from '../src/server.js';
import type { TerrainDocument } from '../src/generate/terrain.js';

// POST /api/terrain 契约：body {seed:number, presetId:string} → 200 TerrainDocument 五键全文；
// 未知 presetId → 400 UNKNOWN_PRESET；seed 缺失/非整数/非正数或字段缺 → 400 BAD_REQUEST；
// 原型链名 presetId（"__proto__" 等）按未知预设处理 → 400 UNKNOWN_PRESET。
// 端到端确定性钉：同 body 两次响应深等（内核确定性 + 序列化稳定的整体证据）。
// 生命周期用 beforeEach/afterEach 构建/关闭 app（case-1 模式，同 routes-presets.test.ts）。
describe('POST /api/terrain', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildServer();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns 200 with a shape-complete TerrainDocument (five keys)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/terrain',
      payload: { seed: 42, presetId: 'preset-temperate' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as TerrainDocument;
    // 形状完整：五键一个不少（Review Focus 2）
    expect(Object.keys(body).sort()).toEqual([
      'gridSize',
      'heightmap',
      'path',
      'props',
      'seed',
    ]);
    expect(body.seed).toBe(42);
    expect(typeof body.gridSize).toBe('number');
    expect(body.gridSize).toBe(64); // preset-temperate gridSize
    expect(body.heightmap).toHaveLength(body.gridSize * body.gridSize);
    expect(Array.isArray(body.props)).toBe(true);
    expect(Array.isArray(body.path)).toBe(true);
  });

  it('returns 400 UNKNOWN_PRESET for an unrecognized presetId', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/terrain',
      payload: { seed: 42, presetId: 'preset-nope' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'UNKNOWN_PRESET' } });
    expect(
      (res.json() as { error: { message: string } }).error.message.length,
    ).toBeGreaterThan(0);
  });

  it('returns 400 BAD_REQUEST when seed is not an integer number', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/terrain',
      payload: { seed: 'abc', presetId: 'preset-temperate' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'BAD_REQUEST' } });
  });

  it('returns 400 UNKNOWN_PRESET for prototype-chain presetId "__proto__"', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/terrain',
      payload: { seed: 42, presetId: '__proto__' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'UNKNOWN_PRESET' } });
  });

  it('returns 400 BAD_REQUEST for a negative seed (positive-integer rule, frontend-aligned)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/terrain',
      payload: { seed: -1, presetId: 'preset-temperate' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'BAD_REQUEST' } });
  });

  it('returns 400 BAD_REQUEST when seed is missing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/terrain',
      payload: { presetId: 'preset-temperate' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'BAD_REQUEST' } });
  });

  it('returns 400 BAD_REQUEST when presetId is missing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/terrain',
      payload: { seed: 42 },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'BAD_REQUEST' } });
  });

  it('is end-to-end deterministic: same body twice deep-equal', async () => {
    const payload = { seed: 7, presetId: 'preset-desert' };
    const res1 = await app.inject({ method: 'POST', url: '/api/terrain', payload });
    const res2 = await app.inject({ method: 'POST', url: '/api/terrain', payload });

    expect(res1.statusCode).toBe(200);
    expect(res2.statusCode).toBe(200);
    expect(res2.json()).toEqual(res1.json());
  });
});
