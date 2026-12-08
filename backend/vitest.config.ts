import { defineConfig } from 'vitest/config';

// API 逻辑（seeded 生成内核/路由）vitest TDD；test/ 下已有 5 个测试文件
// （generate/health/presets/routes-presets/routes-terrain）全量常态绿。
// passWithNoTests 保留为脚手架容忍（空目录场景不假红），非当前状态描述。
export default defineConfig({
  test: {
    environment: 'node',
    passWithNoTests: true,
  },
});
