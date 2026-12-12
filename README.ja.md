# w3d-terrain-generator — エコシステム地形ジェネレーター

[English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | 日本語

xr-know-023 書籍の連動ケースリポジトリ：標高ノイズ地形 + 植被・岩の分布 + 巡回パスを組み合わせたエコシステムサンドボックスで、シード駆動の生成サービスはバックエンドで動作します。
フロントエンドは vanilla TS + Vite + Three.js（書籍 ch1 のテンプレート土台）、バックエンドは Node 22 + Fastify（生成コアはすべてバックエンド側）です。

## ポート一覧

- フロントエンド：dev vite 5808 / prod web 5315、`https://wterrain.xiangru.uk`
- バックエンド：dev api 8808 / prod api 5415（`APP_PORT` 環境変数、fail-fast で必須）
- dev プロキシ：vite の `server.proxy` が `/api` を `http://127.0.0.1:8808` へ転送し、フロントエンドは同一オリジンの相対パスのみを書きます

## ディレクトリ構成

```text
frontend/   vanilla TS + three シーン（ch1 テンプレート土台）+ コントロールパネル
backend/    Fastify API（seeded 生成コア + presets/terrain エンドポイント、backend/data/presets.json によるデータ駆動）
```

## よく使うコマンド

```bash
# フロントエンド（frontend/）
npm run dev        # vite dev server、ポート 5808
npm run build      # tsc && vite build
npm test           # vitest run（純粋ロジックのみテスト、WebGL シーンの偽テストは書かない）

# バックエンド（backend/）
npm run typecheck  # tsc --noEmit
npm test           # vitest run

# バックエンド起動（APP_PORT 必須、fail-fast でフォールバック禁止 — dev api 8808）
# PowerShell：
$env:APP_PORT='8808'; npm run dev   # tsx watch src/server.ts
# bash：
APP_PORT=8808 npm run dev
```

## ヘルスチェック

```bash
# dev（api 8808 起動後）
curl http://127.0.0.1:8808/api/health
# → {"ok":true,"mode":"terrain-generator"}

# prod（tag push で本番反映後）
curl https://wterrain.xiangru.uk/api/health
# → {"ok":true,"mode":"terrain-generator"}；web ヘルスチェック = https://wterrain.xiangru.uk/ が 200 を返すこと
```

## データ駆動（プリセット）

地形パラメータはすべて `backend/data/presets.json` 由来です（TS 側のハードコードはゼロ、起動時検証は fail-fast）：

- `preset-temperate` 温帯森林：octaves 5 / waterLevel 0.35 / 高木が密集（broadleaf + pine）/ デフォルトシード 42
- `preset-desert` 砂漠ゴビ：octaves 3 / waterLevel 0.05 / 砕石・礫岩が密集 / デフォルトシード 7
- `preset-volcanic` 火山列島：octaves 8 / waterLevel 0.2 / 玄武岩・火山渣 + 焦げた木 / デフォルトシード 99

## デプロイ（prod：tag push → 2 コンテナ）

- デプロイ五点セット：`backend/Dockerfile` + `frontend/Dockerfile` + `.github/workflows/ci.yml` + `deploy/w3d-terrain-generator.sh` + `deploy/nginx-vps.conf.example`
- tag push（規約は `v<MAJOR>.<MINOR>.<PATCH>-<YYYYMMDD>`、`git push --tags` 禁止）→ CI が両イメージを build & push
  （`w3d-terrain-generator-api` / `w3d-terrain-generator-web`）→ VPS がコンテナを起動 → ヘルスチェック
- prod 構成：web 静的コンテナ（コンテナ内 :80 → ホスト 5315）+ api コンテナ（tsx で TS を直接実行、`APP_PORT`=5415、ホスト 5415 の単一レイヤー）、
  nginx vhost `wterrain.xiangru.uk` が 1 ドメインで 2 upstream を振り分け（`/` → web、`/api/` → api）
- GitHub Secrets 五点：`DOCKER_USERNAME` / `DOCKER_PASSWORD` / `VPS_HOST` / `VPS_USER` / `VPS_SSH_KEY`
  （`LLM_API_KEY` なし — 本リポジトリは LLM に接続しません）

## 本番リリース受け入れチェックリスト（結合テスト、dev api 8808 と vite 5808 を同時起動）

1. `http://localhost:5808` を開く：3D エコシステムサンドボックスが描画され、右側に地形パラメータパネル（シード入力 / プリセットのドロップダウン / 再生成ボタン）、ステータス行に「已生成 · seed 42 · 温帯森林」相当の生成完了表示が現れること。
2. プリセット切替 ×3：ドロップダウンで「砂漠ゴビ」「火山列島」「温帯森林」の順に切り替え、毎回地形が即座に再生成され、シードがそのプリセットのデフォルト値（7 / 99 / 42）に自動リセットされ、カラーパレットと植被・岩の組み合わせが目視で判別できるほど異なること。
3. シードを変更して「再生成」をクリック：地形がシードに応じて変化し、ステータス行が新しいシードに更新されること。高速連打では最後の 1 リクエストのみ送信（300ms デバウンス）；シード入力が正の整数でない場合、ステータス行が「正の整数のシードを入力してください」相当のエラー状態を示し、ページが壊れないこと。
4. 巡回パスが見えること：3 つのプリセットすべてで、地形に沿った閉ループの巡回線がシーン内に存在する（火山列島では水面を回り込む形状が異なるが、ループは途切れない）。
5. 水位面がプリセットに応じて変化すること：温帯森林（waterLevel 0.35）は明確な水面があり、砂漠ゴビ（0.05）はほぼ無水で、プリセット切替時に水面の高さが即座に反映されること。
6. 植被・岩の分布がプリセット密度に一致すること：温帯森林は高木が林となり、砂漠ゴビは砕石・礫岩が地面を覆い、火山列島は玄武岩が塊状に集合する。植被・岩が浮遊したり地面にめり込んだりせず、互いに最小間隔を保つこと。

## ディシプリン

決定論のハード契約（同シード・同パラメータなら必ず同一出力、`Math.random()`/`Date.now()` の生成コアへの持ち込み禁止）、
バージョン固定（`version-lock.json` がリポジトリ内の真の情報源、正確な 3 セグメントで `^`/`~` なし）、npm は常に npmmirror、
`APP_PORT` は fail-fast でフォールバック禁止、TDD、擬似コードゼロ — 全 iron rules は `CLAUDE.md` を参照。
