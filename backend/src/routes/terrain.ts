import type { FastifyInstance } from 'fastify';
import type { PresetMap } from '../presets.js';
import { generateTerrain } from '../generate/terrain.js';

// 错误码→HTTP 状态映射只发生在这层（本端点两码均 400）。返回字面量联合——
// Fastify 5 的 reply.status 由 response schema 推导合法状态码集合。
// switch 逐码显式列出；default 兜底 400 保证未来新增错误码不静默 5xx，
// 扩展时只加 case（case-1 quote.ts 同款）。
function statusForTerrainError(code: 'BAD_REQUEST' | 'UNKNOWN_PRESET'): 200 | 400 {
  switch (code) {
    case 'BAD_REQUEST':
      return 400;
    case 'UNKNOWN_PRESET':
      return 400;
    default:
      return 400;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// 参数校验先行：body 须为 {seed: 正整数, presetId: 非空即字符串}，不合即 undefined → BAD_REQUEST。
// seed 取正整数（与前端面板校验、presets validator 的 seedDefault > 0 同规则；负数会让
// makeRng throw → 500，必须在边界拦成 400）。seed ≥ 2³² 经 makeRng 的 >>>0 折回 32 位
// （seed 42 ≡ 4294967338，确定性契约按折后值成立）。
// 这是真正的输入校验——下面的 response schema 不校验请求（Fastify 5 fingerprint）。
function parseTerrainRequest(body: unknown): { seed: number; presetId: string } | undefined {
  if (!isRecord(body)) return undefined;
  const { seed, presetId } = body;
  if (typeof seed !== 'number' || !Number.isInteger(seed) || seed <= 0) return undefined;
  if (typeof presetId !== 'string') return undefined;
  return { seed, presetId };
}

// POST /api/terrain：seed + presetId ⇒ 确定性 TerrainDocument（五键全文）。
// schema 只声明响应形状供序列化（fast-json-stringify，不做运行时校验，多余请求字段
// 静默放行不 400——契约漂移的护栏是 routes-terrain.test.ts 的深等断言，勿只信 schema）。
export function registerTerrain(app: FastifyInstance, presets: PresetMap): void {
  app.post(
    '/api/terrain',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            additionalProperties: false,
            required: ['seed', 'gridSize', 'heightmap', 'props', 'path'],
            properties: {
              seed: { type: 'number' },
              gridSize: { type: 'number' },
              heightmap: { type: 'array', items: { type: 'number' } },
              props: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['id', 'kind', 'x', 'y', 'height'],
                  properties: {
                    id: { type: 'string' },
                    kind: { type: 'string' },
                    x: { type: 'number' },
                    y: { type: 'number' },
                    height: { type: 'number' },
                  },
                },
              },
              path: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['x', 'y'],
                  properties: { x: { type: 'number' }, y: { type: 'number' } },
                },
              },
            },
          },
          // 错误响应形状（BAD_REQUEST / UNKNOWN_PRESET 同形）。仅序列化声明——
          // 请求侧校验在 parseTerrainRequest，schema 不做输入校验。
          400: {
            type: 'object',
            additionalProperties: false,
            required: ['error'],
            properties: {
              error: {
                type: 'object',
                additionalProperties: false,
                required: ['code', 'message'],
                properties: {
                  code: { type: 'string' },
                  message: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const parsed = parseTerrainRequest(request.body);
      if (!parsed) {
        return reply
          .status(statusForTerrainError('BAD_REQUEST'))
          .send({
            error: {
              code: 'BAD_REQUEST',
              message: 'body 须为 {seed:number(正整数), presetId:string}',
            },
          });
      }

      // Object.hasOwn 守卫：裸下标会把 "__proto__"/"constructor"/"toString" 等原型链成员
      // 当命中（返回非 undefined 但 .params 为 undefined → 内核 TypeError 500），须归 UNKNOWN_PRESET。
      const preset = Object.hasOwn(presets, parsed.presetId) ? presets[parsed.presetId] : undefined;
      if (preset === undefined) {
        return reply
          .status(statusForTerrainError('UNKNOWN_PRESET'))
          .send({
            error: {
              code: 'UNKNOWN_PRESET',
              message: `unknown presetId: ${parsed.presetId}`,
            },
          });
      }

      return reply.status(200).send(generateTerrain(parsed.seed, preset));
    },
  );
}
