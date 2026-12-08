import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import process from 'node:process';
import fastify, { type FastifyInstance } from 'fastify';
import { loadPresets } from './presets.js';
import { registerHealth } from './routes/health.js';
import { registerPresets } from './routes/presets.js';
import { registerTerrain } from './routes/terrain.js';

// 最小 Fastify 启动壳：buildServer 是路由注册工厂（不监听、测试可注入），
// main 才负责读端口起服。路由一律以 register 函数挂载（测试可直接拿 buildServer 产物 inject）。
export async function buildServer(): Promise<FastifyInstance> {
  const app = fastify({ logger: true });

  // 预设集启动期加载 + fail-fast 校验（结构非法即 throw，镜像 case-1 的 loadCatalog）
  const presetsPath = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'data',
    'presets.json',
  );
  const presets = loadPresets(presetsPath);

  registerHealth(app);
  registerPresets(app, presets);
  registerTerrain(app, presets);

  return app;
}

export async function main(): Promise<void> {
  // APP_PORT fail-fast 必填禁兜底（家族纪律）：缺失即抛，禁默认端口静默兜底
  const portRaw = process.env.APP_PORT;
  if (portRaw === undefined || portRaw === '') {
    throw new Error('APP_PORT is required');
  }
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`APP_PORT must be a positive integer, got: ${portRaw}`);
  }

  const app = await buildServer();
  // bind 全接口：容器部署（api 5415 双层映射 vhost）依赖非 localhost 绑定
  await app.listen({ port, host: '0.0.0.0' });
}

// 仅经 tsx/node 直接运行本文件时才起服；被测试 import 时不自动监听
const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
