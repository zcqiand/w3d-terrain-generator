import type { FastifyInstance } from 'fastify';

// 家族探活契约（agent.md 统一形状）：GET /api/health → {"ok":true,"mode":"terrain-generator"}
// schema 钉死响应形状：additionalProperties:false 保证多一字段即 500（契约面漂移在测试期暴露）。
export function registerHealth(app: FastifyInstance): void {
  app.get(
    '/api/health',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            additionalProperties: false,
            required: ['ok', 'mode'],
            properties: {
              ok: { type: 'boolean', const: true },
              mode: { type: 'string', const: 'terrain-generator' },
            },
          },
        },
      },
    },
    async () => ({ ok: true, mode: 'terrain-generator' }),
  );
}
