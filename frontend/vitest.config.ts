import { defineConfig } from 'vitest/config';

// 前端 vitest 只测纯逻辑（生成客户端/面板状态）；
// 本任务尚无测试文件，passWithNoTests 让空跑通过。
// WebGL 场景不写 jsdom 假测试（CLAUDE.md 铁律），环境用 node 即可。
export default defineConfig({
  test: {
    environment: 'node',
    passWithNoTests: true,
  },
});
