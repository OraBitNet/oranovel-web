# syntax=docker/dockerfile:1.7
#
# oranovel-web 生产镜像。
#
# 三阶段：
#   1. deps   —— 只装依赖，利用 Docker 层缓存（package*.json 不变就不重装）
#   2. build  —— 产出 .next/standalone + .next/static；构建期需要 API 可达
#                （Server Component 会在构建期预渲染公开页）
#   3. runtime—— 只带 standalone 产物，非 root 运行
#
# 注意：`next build` 会预渲染公开页，构造时需要能把 API 拉到数据。拉不到时
# 服务端取数会降级为空页面（见 src/lib/api/server.ts），因此构建不会失败，
# 但首屏会是空状态。生产构建请传入可达的 API_INTERNAL_URL。
#
# syntax 指令必须是文件第一行才生效；写在注释后面会被 Docker 忽略。

ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat
COPY package.json package-lock.json ./
RUN npm ci

FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ARG API_INTERNAL_URL=http://localhost:8080
ARG NEXT_PUBLIC_API_BASE=http://localhost:8080/api/v1
ARG NEXT_PUBLIC_MEDIA_BASE=http://localhost:8080
ARG SITE_URL=http://localhost:3000
ENV API_INTERNAL_URL=${API_INTERNAL_URL} \
    NEXT_PUBLIC_API_BASE=${NEXT_PUBLIC_API_BASE} \
    NEXT_PUBLIC_MEDIA_BASE=${NEXT_PUBLIC_MEDIA_BASE} \
    SITE_URL=${SITE_URL}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# public/ 是 Next 的静态资源目录，可以暂时为空。Git 不跟踪空目录，
# 干净检出时它可能整个不存在；这里补一条 mkdir，让下面 runtime 阶段的
# COPY 不依赖「仓库里恰好有个非空 public」这种偶然条件。
RUN mkdir -p public
RUN npm run build

FROM node:${NODE_VERSION}-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# node 镜像自带 uid/gid 1000 的 node 用户；直接复用它而不是新建。
RUN mkdir -p /app/.next && chown -R node:node /app
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static

USER node
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# standalone 输出自带 server.js；不经过 `npm start`（那需要完整的 node_modules）。
CMD ["node", "server.js"]
