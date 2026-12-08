# Changelog

本仓所有显著变更记录于此。
格式遵 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)；版本号遵 semver
`v<MAJOR>.<MINOR>.<PATCH>-<YYYYMMDD>`（tag 规约见 `CLAUDE.md`）。

## [v0.1.0-20261208] - 2026-12-08

首个线上版本：tag `v0.1.0-20261208` 首航 `https://wterrain.xiangru.uk`（web 5315 /
api 5415），CI Tests+deploy 双绿，live 探活全绿（web 200 / health mode="terrain-generator"
/ presets 三预设 / terrain 200+边界 400+同 seed 双拍字节级一致）。

## [Unreleased]

### Added

- **脚手架**：frontend（vanilla TS + Vite + Three.js，ch1 模板底座）+ backend（Node 22 + Fastify）双包结构；`version-lock.json` 仓内版本真源（three@0.187.0 / typescript@7.0.2 / vite@8.4.1 精确三段）。
- **生成内核**（TDD，vitest 先红后绿，确定性硬契约）：自研 mulberry32 seeded PRNG + fBm 噪声高程地形；props 泊松散布（按 kind 密度 + 最小间距）；巡检路径闭环规划（含水世界退化面）。
- **预设集**：数据驱动 `backend/data/presets.json`（温带森林 / 荒漠戈壁 / 火山群岛三预设，参数/色板/植被密度全在数据文件，启动校验 fail-fast，TS 零硬编码）。
- **API**：
  - `GET /api/health` → `{"ok":true,"mode":"terrain-generator"}`（家族探活契约）
  - `GET /api/presets` → 预设数组全文（id/label/params），供前端预设面板消费
  - `POST /api/terrain` → seed + presetId ⇒ 确定性 TerrainDocument（五键全文）；契约形状由深等测试钉住（Fastify 5 response schema 只序列化不校验）
- **3D 场景**：高程分层着色地形网格 + 水位面（y = waterLevel × HEIGHT_SCALE）+ props 按 kind 分组 InstancedMesh 合批（count=0 空退化合法）+ 巡检路径闭环线；每轮重生成先 disposeContent 释放上一场资源。
- **前端交互**：地形生成客户端（错误归一三层 + AbortController）+ 种子/预设参数面板（`data-fn` 锚 seed-input / preset-select / regenerate / terrain-status，服务端文案 escapeHtml 统一转义）+ 300ms 防抖护法（世代序号丢弃晚到旧响应）+ main 接线（预设拉取失败全页错误态可重试，启动尾程世代校验）。
- **渲染器工厂接缝**：`frontend/src/render/rendererFactory.ts`（全仓唯一 `new THREE.WebGLRenderer` 处）；ch22 WebGPU 双轨回填只动该文件。
- **部署链**：双容器部署五件套（`backend/Dockerfile` + `frontend/Dockerfile` + `.github/workflows/ci.yml` + `deploy/w3d-terrain-generator.sh` + `deploy/nginx-vps.conf.example`）；tag push → 双镜像 `w3d-terrain-generator-{api,web}` → `https://wterrain.xiangru.uk`（web 5315 / api 5415，api 容器 tsx 直跑 TS、`APP_PORT` fail-fast 无镜像内兜底）；GitHub Secrets 五件（无 `LLM_API_KEY`——本仓不接 LLM）。
- **文档**：`CLAUDE.md` 铁律（含 WebGPU 接缝债务注记）、`README.md` 值表/常用命令/探活/数据驱动/部署/上线验收清单、本文件。
