COMPOSE := docker compose -f deploy/local/docker-compose.yml

.PHONY: up down reset logs check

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

check:
	npm run lint
	npm run format:check
	npm run typecheck
	npm run test
	npm run test:realm
