import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildServer } from '../src/server.js';
import { loadPresets } from '../src/presets.js';

// GET /api/presets 契约：返回预设数组（每项含 id/label/params 全文）。
// 生命周期用 beforeEach/afterEach 构建/关闭 app（case-1 模式，同 health.test.ts）。
describe('GET /api/presets', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildServer();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns 200 with the three presets in full', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/presets' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');

    const body = res.json() as Array<{ id: string; label: string; params: unknown }>;
    expect(Array.isArray(body)).toBe(true);
    expect(body.map((p) => p.id).sort()).toEqual([
      'preset-desert',
      'preset-temperate',
      'preset-volcanic',
    ]);
  });

  it('each preset item carries exactly id/label/params', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/presets' });

    expect(res.statusCode).toBe(200);
    const body = res.json() as Array<Record<string, unknown>>;
    for (const item of body) {
      expect(Object.keys(item).sort()).toEqual(['id', 'label', 'params']);
      expect(typeof item.label).toBe('string');
      expect((item.label as string).length).toBeGreaterThan(0);
      expect(typeof item.params).toBe('object');
    }
  });

  it('returns params full text exactly as stored in data/presets.json', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/presets' });

    expect(res.statusCode).toBe(200);
    const body = res.json() as Array<{ id: string; label: string; params: unknown }>;
    const byId = new Map(body.map((p) => [p.id, p]));

    const temperate = byId.get('preset-temperate');
    expect(temperate?.label).toBe('温带森林');
    const temperateParams = temperate?.params as Record<string, unknown> | undefined;
    expect(temperateParams).toMatchObject({
      gridSize: 64,
      octaves: 5,
      waterLevel: 0.35,
    });
    expect(Array.isArray(temperateParams?.propTypes)).toBe(true);
    expect(Array.isArray(temperateParams?.palette)).toBe(true);

    const desert = byId.get('preset-desert');
    expect(desert?.label).toBe('荒漠戈壁');
    expect(desert?.params).toMatchObject({ waterLevel: 0.05 });

    const volcanic = byId.get('preset-volcanic');
    expect(volcanic?.label).toBe('火山群岛');
    expect(volcanic?.params).toMatchObject({ waterLevel: 0.2 });
  });

  // 直通契约深等钉（Task 3 minor ①）：响应体与 loadPresets 从 data/presets.json
  // 加载的预设全文逐值深等——数据驱动直通，路由层零改写零增删。
  it('passes through presets.json verbatim (deep-equal to loadPresets output)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/presets' });

    expect(res.statusCode).toBe(200);
    const presetsPath = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      '..',
      'data',
      'presets.json',
    );
    const expected = loadPresets(presetsPath);
    expect(res.json()).toEqual(Object.values(expected));
  });
});
