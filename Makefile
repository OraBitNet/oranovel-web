# oranovel-web 的常用操作。与 oranovel-api 的 Makefile 保持同一套目标名，
# 让两个仓库的心智模型一致。

VERSION ?= dev

.PHONY: install dev build start typecheck lint verify image clean

install:
	npm ci

dev:
	npm run dev

build:
	npm run build

## 本地起生产构建（需要 .env.local 或已导出的 API 地址）
start: build
	npm run start

typecheck:
	npm run typecheck

lint:
	npm run lint

## 提交前完整检查：类型 + lint + 构建 + compose 语法
verify: typecheck lint build verify-deploy

## 只校验部署编排，不跑构建：CI 里与镜像构建并行
verify-deploy:
	docker compose -f deploy/docker-compose.yml config >/dev/null

## 构建生产镜像（不推送）
image:
	docker build \
		--build-arg API_INTERNAL_URL=$${API_INTERNAL_URL:-http://host.docker.internal:8080} \
		--build-arg NEXT_PUBLIC_API_BASE=$${NEXT_PUBLIC_API_BASE:-http://localhost:8080/api/v1} \
		--build-arg NEXT_PUBLIC_MEDIA_BASE=$${NEXT_PUBLIC_MEDIA_BASE:-http://localhost:8080} \
		--build-arg SITE_URL=$${SITE_URL:-http://localhost:3000} \
		-t oranovel-web:$(VERSION) .

clean:
	rm -rf .next out
