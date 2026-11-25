COMPOSE := docker compose -f deploy/local/docker-compose.yml

.PHONY: up down reset logs check theme e2e design-dist

DESIGN_SRC ?= ../opendatahub-design

design-dist:
	@test -f $(DESIGN_SRC)/packages/ui/dist/index.js || { echo "Build the design system first: npm run build -w packages/ui in $(DESIGN_SRC)"; exit 1; }
	@test -f $(DESIGN_SRC)/packages/widgets/dist/odh-map-view.js || { echo "Build the dashboard widgets first: npm run build -w packages/widgets in $(DESIGN_SRC)"; exit 1; }

up: design-dist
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

e2e:
	pnpm --filter @opendatahub/console run test:e2e
	pnpm --filter @opendatahub/discovery run test:e2e
	pnpm --filter @opendatahub/backoffice run test:e2e

check:
	pnpm exec turbo run lint lint:root format:check typecheck test gen:check check:theme catalogue:check
	pnpm run test:realm
