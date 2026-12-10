# w3d-terrain-generator 生态地形生成器

简体中文 | [繁體中文](README.zh-TW.md) | [English](README.en.md) | [日本語](README.ja.md)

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
npm run typecheck  # tsc --noEmit
npm test           # vitest run

# 后端起服（APP_PORT 必填，fail-fast 禁兜底——dev api 8808）
# PowerShell：
$env:APP_PORT='8808'; npm run dev   # tsx watch src/server.ts
# bash：
APP_PORT=8808 npm run dev
```

## 探活命令

```bash
# dev（api 8808 起后）
curl http://127.0.0.1:8808/api/health
# → {"ok":true,"mode":"terrain-generator"}

# prod（tag push 上线后）
curl https://wterrain.xiangru.uk/api/health
# → {"ok":true,"mode":"terrain-generator"}；web 探活 = https://wterrain.xiangru.uk/ 返回 200
```

## 数据驱动（预设）

地形参数全量出自 `backend/data/presets.json`（TS 零硬编码，启动校验 fail-fast）：

- `preset-temperate` 温带森林：octaves 5 / waterLevel 0.35 / 乔木密集（broadleaf + pine）/ 默认种子 42
- `preset-desert` 荒漠戈壁：octaves 3 / waterLevel 0.05 / 碎石砾岩密集 / 默认种子 7
- `preset-volcanic` 火山群岛：octaves 8 / waterLevel 0.2 / 玄武岩火山渣 + 焦木 / 默认种子 99

## 部署（prod：tag push → 双容器）

- 部署五件套：`backend/Dockerfile` + `frontend/Dockerfile` + `.github/workflows/ci.yml` + `deploy/w3d-terrain-generator.sh` + `deploy/nginx-vps.conf.example`
- tag push（规约 `v<MAJOR>.<MINOR>.<PATCH>-<YYYYMMDD>`，禁 `git push --tags`）→ CI build & push 双镜像
  `w3d-terrain-generator-api` / `w3d-terrain-generator-web` → VPS 拉起容器 → 探活
- prod 形态：web 静态容器（容器内 :80 → host 5315）+ api 容器（tsx 直跑 TS，`APP_PORT`=5415，host 5415 单层），
  nginx vhost `wterrain.xiangru.uk` 一域双 upstream（`/` → web，`/api/` → api）
- GitHub Secrets 五件：`DOCKER_USERNAME` / `DOCKER_PASSWORD` / `VPS_HOST` / `VPS_USER` / `VPS_SSH_KEY`
  （无 `LLM_API_KEY`——本仓不接 LLM）

## 上线验收清单（联调，dev api 8808 + vite 5808 同起）

1. 打开 `http://localhost:5808`：3D 生态沙盘渲染 + 右侧地形参数面板（种子输入 / 预设下拉 / 重新生成按钮）+ 状态行显「已生成 · seed 42 · 温带森林」。
2. 预设切换 ×3：下拉依次切「荒漠戈壁」「火山群岛」「温带森林」，每次地形即重生成、种子自动重置为该预设默认值（7 / 99 / 42），色板与植被岩石组合肉眼可辨地不同。
3. 改种子后点「重新生成」：地形随种子变化，状态行更新为新 seed；快速连点多次只发最后一次请求（300ms 防抖）；种子输入非正整数时状态行显「请输入正整数种子」错误态，页面不挂。
4. 巡检路径可见：三个预设下场景均有一条贴地闭环巡检线（火山群岛水面包绕形态不同但闭环不断）。
5. 水位面随预设变化：温带森林（waterLevel 0.35）有明显水面，荒漠戈壁（0.05）近乎无水，切预设时水面高度即时反映。
6. 植被岩石分布符合预设密度：温带森林乔木成林、荒漠戈壁碎石砾岩铺地、火山群岛玄武岩聚簇；植被岩石不悬浮不穿地、彼此保持最小间距。

## 纪律

确定性硬契约（同 seed 同参数必同输出，禁 `Math.random()`/`Date.now()` 进生成内核）、
版本锁定（`version-lock.json` 为仓内真源，精确三段无 `^`/`~`）、npm 一律 npmmirror、
`APP_PORT` fail-fast 禁兜底、TDD、零伪代码——全量铁律见 `CLAUDE.md`。

## 配套书籍及章节映射

> 同一案例仓后续接入其他书籍时，在此节下新增书籍小节。

### 书一《Web 3D 资产工程：Three.js × Blender 全链管线》（卷五）

- 书稿定位：xr-know-023，第 26 章正文代码块挂本仓 `source=` 锚点
- 配套版本：`v0.1.1-20261210`（registry 冻结 tag，代码以此为准）

| 章 | 章题 | 对应源文件 |
| :--- | :--- | :--- |
| 26 | 案例二 生态地形生成器 | `backend/src/generate/rng.ts` + `backend/src/generate/noise.ts` + `backend/src/generate/terrain.ts` + `backend/src/generate/props.ts` + `backend/src/generate/path.ts` + `backend/src/routes/terrain.ts` + `frontend/src/render/rendererFactory.ts` + `frontend/src/scene/terrainScene.ts` + `frontend/src/main.ts` + `frontend/src/ui/terrainPanel.ts` + `frontend/src/ui/escape.ts` + `frontend/src/style.css` |

