COMPOSE := docker compose -f deploy/local/docker-compose.yml

.PHONY: up down reset logs check theme

up:
	$(COMPOSE) up -d --build --wait
	@echo "Local ecosystem is up: http://auth.localhost:8800/auth and http://account.localhost:8800"

down:
	$(COMPOSE) down

reset:
	$(COMPOSE) down -v
	$(MAKE) up

logs:
	$(COMPOSE) logs -f

theme:
	pnpm --filter @opendatahub/i18n run export:theme
	node deploy/keycloak-theme/build.mjs

check:
	pnpm exec turbo run lint lint:root format:check typecheck test gen:check check:theme
	pnpm run test:realm
