# =============================================================================
# w3d-terrain-generator — API 生产镜像（Fastify + tsx 直跑 TS）
#
#   harness-textrpg 同款接线：CI build context=仓根（ci.yml context: . +
#   file: backend/Dockerfile），故 COPY 路径一律 backend/ 前缀（相对仓根），
#   容器布局镜像仓库布局（/app/backend）。单段 node:22-alpine（lab-rules
#   同款运行形态）：tsx 在 devDependencies，生产跑 TS 必需——npm ci 装
#   全量依赖，不 prune。
#
# 端口：容器内监听 APP_PORT=5415（host=container 单层映射，agent 家族 api 段）。
#       APP_PORT 不在镜像内 ENV 兜底——server 启动 fail-fast 读 env，键由
#       deploy 脚本的 --env-file 保证（suite 硬规则 §1：禁 env 默认值兜底，
#       禁镜像内兜底同理）。
#
# 改端口三处同步：本文件 HEALTHCHECK / deploy/w3d-terrain-generator.sh /
# deploy/nginx-vps.conf.example（5415 出现在三处，漏一处=探针 connection refused）。
#
# 探针（deploy-chain-fingerprints 总账两条在案）：
#   - wget -q -O /dev/null 真拉 GET（--spider 发 HEAD 会 405 假红，ktor 首航指纹）
#   - 地址用 127.0.0.1 字面量（busybox wget localhost→::1 指纹，2026-10-06 在案）
#   - HEALTHCHECK 不能读 env-file 键，端口写死字面量
# =============================================================================

FROM node:22-alpine

# build context=仓根：COPY 源路径一律 backend/ 前缀（评审修复 2026-12-08：
# 原版无前缀=按仓根解析落空，首次 tag push 必红）。落点在 /app/backend。
WORKDIR /app/backend

# 缓存友好分层：先拷 lock 面（依赖下载层），npmmirror 走 backend/.npmrc
COPY backend/.npmrc backend/package.json backend/package-lock.json ./
RUN npm ci

# 业务件：src（服务代码）+ data（预设数据 presets.json，启动时加载）
COPY backend/src ./src
COPY backend/data ./data

# node:22-alpine 自带 uid 1000 的 node 用户
USER node
ENV TZ=UTC

EXPOSE 5415

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:5415/api/health || exit 1

# tsx 直跑 src/server.ts（禁 tsc emit：server.ts 从 import.meta.url 推数据路径，
# rootDir 折叠到 dist 会把 data/ 解析到 backend/dist/data——Task 3 minor ④ 在案）
CMD ["./node_modules/.bin/tsx", "src/server.ts"]
