import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchPresets, postTerrain, TerrainError } from './terrainClient';
import type { PresetDocument, TerrainDocument } from './terrainClient';

const presetPayload: PresetDocument[] = [
  {
    id: 'preset-temperate',
    label: '温带森林',
    params: {
      gridSize: 64,
      octaves: 5,
      waterLevel: 0.35,
      seedDefault: 42,
      minSpacing: 0.03,
      propTypes: [{ id: 'broadleaf', kind: 'tree', density: 0.45 }],
      palette: ['#3f6d4e', '#4a7c3f', '#6b8e5a', '#8b6f47', '#5c5346'],
    },
  },
];

const terrainPayload: TerrainDocument = {
  seed: 42,
  gridSize: 4,
  heightmap: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 0.0, 0.2, 0.4, 0.6, 0.8, 1.0],
  props: [{ id: 'broadleaf', kind: 'tree', x: 0.25, y: 0.5, height: 0.6 }],
  path: [
    { x: 0.1, y: 0.1 },
    { x: 0.9, y: 0.2 },
    { x: 0.8, y: 0.9 },
    { x: 0.1, y: 0.8 },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchPresets', () => {
  it('GET /api/presets（相对路径）并返回预设数组', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => presetPayload,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const presets = await fetchPresets();
    expect(presets).toEqual(presetPayload);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/presets');
  });

  it('fetch reject（断链）→ TerrainError.code = NETWORK', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    const err = await fetchPresets().then(
      () => {
        throw new Error('应抛 TerrainError 而非 resolve');
      },
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(TerrainError);
    expect((err as TerrainError).code).toBe('NETWORK');
  });
});

describe('postTerrain', () => {
  it('POST /api/terrain body {seed, presetId}，2xx 返回 TerrainDocument', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => terrainPayload,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const doc = await postTerrain(42, 'preset-temperate');
    expect(doc).toEqual(terrainPayload);
    expect(fetchMock).toHaveBeenCalledWith('/api/terrain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seed: 42, presetId: 'preset-temperate' }),
    });
  });

  it('400 响应解析 {error:{code,message}} → TerrainError.code = UNKNOWN_PRESET', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 400,
        json: async () => ({
          error: { code: 'UNKNOWN_PRESET', message: '未知预设：preset-x' },
        }),
      })),
    );

    const err = await postTerrain(42, 'preset-x').then(
      () => {
        throw new Error('应抛 TerrainError 而非 resolve');
      },
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(TerrainError);
    expect((err as TerrainError).code).toBe('UNKNOWN_PRESET');
    expect((err as TerrainError).message).toBe('未知预设：preset-x');
  });

  it('400 BAD_REQUEST 同款映射', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 400,
        json: async () => ({
          error: { code: 'BAD_REQUEST', message: 'seed 必须是整数' },
        }),
      })),
    );

    const err = await postTerrain(Number.NaN, 'preset-temperate').then(
      () => {
        throw new Error('应抛 TerrainError 而非 resolve');
      },
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(TerrainError);
    expect((err as TerrainError).code).toBe('BAD_REQUEST');
  });

  it('非 2xx 且响应体非 JSON → HTTP 状态码兜底形状', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 502,
        json: async () => {
          throw new SyntaxError('Unexpected token');
        },
      })),
    );

    const err = await postTerrain(42, 'preset-temperate').then(
      () => {
        throw new Error('应抛 TerrainError 而非 resolve');
      },
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(TerrainError);
    expect((err as TerrainError).code).toBe('HTTP_502');
  });

  it('fetch reject（断链）→ TerrainError.code = NETWORK', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    const err = await postTerrain(42, 'preset-temperate').then(
      () => {
        throw new Error('应抛 TerrainError 而非 resolve');
      },
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(TerrainError);
    expect((err as TerrainError).code).toBe('NETWORK');
  });

  it('init 透传：AbortSignal 原样进入 fetch 调用', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => terrainPayload,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const controller = new AbortController();
    await postTerrain(42, 'preset-temperate', { signal: controller.signal });
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.signal).toBe(controller.signal);
  });
});
