# CLAUDE.md — w3d-terrain-generator

xr-know-023 书配套案例仓（书三 agent 家族形状：不受 suite 门禁，无 `.harness`）。
生态地形生成器：高程噪声地形 + 植被岩石分布 + 巡检路径生态沙盘，种子化生成服务在后端。

## 铁律

- **确定性硬契约**：`generateTerrain` 同 seed 同参数必同输出，禁 `Math.random()`/`Date.now()` 进生成内核
- **版本锁定**：`three@0.187.0` / `typescript@7.0.2` / `vite@8.4.1` 精确三段、无 `^`/`~`；
  其余依赖安装后钉精确版；`version-lock.json` 为仓内版本真源，改版与 package.json 同 commit；
  `package-lock.json` 随仓提交
- **npm 一律 `--registry=https://registry.npmmirror.com`**（仓 `.npmrc` 已钉死）
- **`APP_PORT` fail-fast 必填禁兜底**：缺失必须 throw，禁默认端口静默兜底
- **数据驱动**：预设（地形参数/色板/植被密度等）出自 `backend/data/presets.json`，禁止硬编码进 TS
- **TDD**：API 逻辑 vitest 先红后绿；WebGL 场景不写 jsdom 假测试，前端 vitest 只测纯逻辑
- **前端不加 React/Vue**；前端验收 = `npm run build`（tsc strict + vite）+ vitest + 上线验收清单
- **零伪代码**：无 `TODO`/`pass`/`...` 占位
- **git**：分支 `main`；commit 尾注 `Co-Authored-By: Claude Code <noreply@anthropic.com>`；
  禁 `git add -A`；tag 规约 `v<MAJOR>.<MINOR>.<PATCH>-<YYYYMMDD>`；禁 `git push --tags`
- **过程件进 `_work/`**（整目录 .gitignore）；正式区同名正式件有且仅有一个
- 端口：prod web 5315 / api 5415；dev vite 5808 / api 8808；域名 `wterrain.xiangru.uk`
- **WebGPU 接缝债务注记**：渲染器创建已收进单一工厂接缝 `frontend/src/render/rendererFactory.ts`
  （`createRenderer()`，全仓唯一 `new THREE.WebGLRenderer` 处）；ch22 WebGPU 双轨回填只动该文件

## 探活契约

`GET /api/health` → `{"ok":true,"mode":"terrain-generator"}`；web `/` 200。
（路由本体在 Task 2 落位；本契约先在此钉死。）
