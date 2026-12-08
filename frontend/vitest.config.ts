import { defineConfig } from 'vitest/config';

// 前端 vitest 只测纯逻辑（生成客户端/面板状态）；src/ 下已有 3 个测试文件
// （terrainClient/terrainScene/regenGuard）全量常态绿。
// passWithNoTests 保留为脚手架容忍（空目录场景不假红），非当前状态描述。
// WebGL 场景不写 jsdom 假测试（CLAUDE.md 铁律），环境用 node 即可。
export default defineConfig({
  test: {
    environment: 'node',
    passWithNoTests: true,
  },
});
