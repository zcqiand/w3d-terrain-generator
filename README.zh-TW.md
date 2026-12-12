# w3d-terrain-generator 生態地形生成器

[English](README.md) | [简体中文](README.zh-CN.md) | 繁體中文 | [日本語](README.ja.md)

xr-know-023 書配套案例倉：高程噪聲地形 + 植被岩石分佈 + 巡檢路徑生態沙盤，種子化生成服務在後端。
前端 vanilla TS + Vite + Three.js（書 ch1 模板底座），後端 Node 22 + Fastify（生成核心全在後端）。

## 值表

- 前端：dev vite 5808 / prod web 5315，`https://wterrain.xiangru.uk`
- 後端：dev api 8808 / prod api 5415（`APP_PORT` 環境變數，fail-fast 必填）
- dev 代理：vite `server.proxy` 把 `/api` 轉發到 `http://127.0.0.1:8808`，前端只寫同源相對路徑

## 目錄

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

## 資料驅動（預設）

地形引數全量出自 `backend/data/presets.json`（TS 零硬編碼，啟動校驗 fail-fast）：

- `preset-temperate` 溫帶森林：octaves 5 / waterLevel 0.35 / 喬木密集（broadleaf + pine）/ 預設種子 42
- `preset-desert` 荒漠戈壁：octaves 3 / waterLevel 0.05 / 碎石礫岩密集 / 預設種子 7
- `preset-volcanic` 火山群島：octaves 8 / waterLevel 0.2 / 玄武岩火山渣 + 焦木 / 預設種子 99

## 部署（prod：tag push → 雙容器）

- 部署五件套：`backend/Dockerfile` + `frontend/Dockerfile` + `.github/workflows/ci.yml` + `deploy/w3d-terrain-generator.sh` + `deploy/nginx-vps.conf.example`
- tag push（規約 `v<MAJOR>.<MINOR>.<PATCH>-<YYYYMMDD>`，禁 `git push --tags`）→ CI build & push 雙映象
  `w3d-terrain-generator-api` / `w3d-terrain-generator-web` → VPS 拉起容器 → 探活
- prod 形態：web 靜態容器（容器內 :80 → host 5315）+ api 容器（tsx 直跑 TS，`APP_PORT`=5415，host 5415 單層），
  nginx vhost `wterrain.xiangru.uk` 一域雙 upstream（`/` → web，`/api/` → api）
- GitHub Secrets 五件：`DOCKER_USERNAME` / `DOCKER_PASSWORD` / `VPS_HOST` / `VPS_USER` / `VPS_SSH_KEY`
  （無 `LLM_API_KEY`——本倉不接 LLM）

## 上線驗收清單（聯調，dev api 8808 + vite 5808 同起）

1. 開啟 `http://localhost:5808`：3D 生態沙盤渲染 + 右側地形引數面板（種子輸入 / 預設下拉 / 重新生成按鈕）+ 狀態行顯「已生成 · seed 42 · 溫帶森林」。
2. 預設切換 ×3：下拉依次切「荒漠戈壁」「火山群島」「溫帶森林」，每次地形即重生成、種子自動重置為該預設預設值（7 / 99 / 42），色板與植被岩石組合肉眼可辨地不同。
3. 改種子後點「重新生成」：地形隨種子變化，狀態行更新為新 seed；快速連點多次只發最後一次請求（300ms 防抖）；種子輸入非正整數時狀態行顯「請輸入正整數種子」錯誤態，頁面不掛。
4. 巡檢路徑可見：三個預設下場景均有一條貼地閉環巡檢線（火山群島水面包繞形態不同但閉環不斷）。
5. 水位面隨預設變化：溫帶森林（waterLevel 0.35）有明顯水面，荒漠戈壁（0.05）近乎無水，切預設時水面高度即時反映。
6. 植被岩石分佈符合預設密度：溫帶森林喬木成林、荒漠戈壁碎石礫岩鋪地、火山群島玄武岩聚簇；植被岩石不懸浮不穿地、彼此保持最小間距。

## 紀律

確定性硬契約（同 seed 同引數必同輸出，禁 `Math.random()`/`Date.now()` 進生成核心）、
版本鎖定（`version-lock.json` 為倉內真源，精確三段無 `^`/`~`）、npm 一律 npmmirror、
`APP_PORT` fail-fast 禁兜底、TDD、零虛擬碼——全量鐵律見 `CLAUDE.md`。
