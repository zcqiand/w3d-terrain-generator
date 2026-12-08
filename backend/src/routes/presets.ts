import type { FastifyInstance } from 'fastify';
import type { Preset, PresetMap } from '../presets.js';

// GET /api/presets：返回预设数组（每项含 id/label/params 全文），供前端预设面板消费。
// 数据源由 buildServer 启动期 loadPresets 校验后注入——路由层零校验、零硬编码预设内容。
// schema 声明响应形状供序列化（Fastify 5 response schema 走 fast-json-stringify，不做运行时校验，
// 同 health.ts 注记）；params 结构真值由 presets.ts 的启动校验与 presets.test.ts 共同钉住。
export function registerPresets(app: FastifyInstance, presets: PresetMap): void {
  app.get(
    '/api/presets',
    {
      schema: {
        response: {
          200: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'label', 'params'],
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                params: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
      },
    },
    async () => Object.values(presets) satisfies Preset[],
  );
}
