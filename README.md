# w3d-terrain-generator 生态地形生成器

xr-know-023 书配套案例仓：高程噪声地形 + 植被岩石分布 + 巡检路径生态沙盘，种子化生成服务在后端。
前端 vanilla TS + Vite + Three.js（书 ch1 模板底座），后端 Node 22 + Fastify（生成内核全在后端）。

## 值表

- 前端：dev vite 5808 / prod web 5315，`https://wterrain.xiangru.uk`
- 后端：dev api 8808 / prod api 5415（`APP_PORT` 环境变量，fail-fast 必填）
- dev 代理：vite `server.proxy` 把 `/api` 转发到 `http://127.0.0.1:8808`，前端只写同源相对路径

## 目录

```text
frontend/   vanilla TS + three 场景（ch1 模板底座）+ 控制面板
backend/    Fastify API（seeded 生成内核 + presets/terrain 端点，数据驱动 backend/data/presets.json）
```

## 常用命令

```bash
# 前端（frontend/）
npm run dev        # vite dev server，端口 5808
npm run build      # tsc && vite build
npm test           # vitest run（只测纯逻辑，WebGL 场景不写假测试）

# 后端（backend/）
npm run dev        # tsx watch src/server.ts（APP_PORT 必填）
npm run typecheck  # tsc --noEmit
npm test           # vitest run
```

## 探活命令

```bash
# dev（api 8808 起后）
curl http://127.0.0.1:8808/api/health
# → {"ok":true,"mode":"terrain-generator"}

# prod（部署链在后续任务落位）
curl https://wterrain.xiangru.uk/api/health
# → {"ok":true,"mode":"terrain-generator"}；web 探活 = https://wterrain.xiangru.uk/ 返回 200
```

## 纪律

确定性硬契约（同 seed 同参数必同输出，禁 `Math.random()`/`Date.now()` 进生成内核）、
版本锁定（`version-lock.json` 为仓内真源，精确三段无 `^`/`~`）、npm 一律 npmmirror、
`APP_PORT` fail-fast 禁兜底、TDD、零伪代码——全量铁律见 `CLAUDE.md`。
