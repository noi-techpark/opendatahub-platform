# One image per app, for local, test and prod: the build of apps/<APP> served by nginx, with
# /config.js and /robots.txt written from the environment each time the container starts.
#
#   docker build -f deploy/app.Dockerfile --build-arg APP=console \
#     --build-context design=../opendatahub-design -t opendatahub-console .
#
# The design system is a `file:` dependency outside this repository, so it comes in as the build
# context `design`. Its dist/ must exist: `npm run build -w packages/ui` in opendatahub-design.
# The same goes for the dashboard widgets: `npm run build -w packages/widgets` there builds the files
# the console serves under /widgets/ and the catalogue that pins them by hash.

ARG NODE_IMAGE=docker.io/library/node:22.23-alpine

FROM ${NODE_IMAGE} AS build
ARG APP
RUN corepack enable
# The workspace lives in /repo so that the `file:../opendatahub-design/...` of the lockfile
# resolves to /opendatahub-design, the same relative place as next to a checkout.
WORKDIR /repo
COPY --from=design packages/ui/package.json /opendatahub-design/packages/ui/package.json
COPY --from=design packages/ui/dist /opendatahub-design/packages/ui/dist
COPY --from=design packages/ui/tailwind /opendatahub-design/packages/ui/tailwind
COPY --from=design packages/widgets/package.json /opendatahub-design/packages/widgets/package.json
COPY --from=design packages/widgets/catalogue.json /opendatahub-design/packages/widgets/catalogue.json
COPY --from=design packages/widgets/src /opendatahub-design/packages/widgets/src
COPY --from=design packages/widgets/dist /opendatahub-design/packages/widgets/dist
COPY . .
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile
# The console serves widget files by the hash its committed catalogue pins; an image whose files or
# catalogue differ from the design repository's is not built.
RUN if [ "$APP" = "console" ]; then pnpm --filter @opendatahub/console run catalogue:check; fi
RUN pnpm exec turbo run build --filter="@opendatahub/${APP}"

FROM ${NODE_IMAGE} AS runtime
ARG APP
# Whether the app may be indexed in production; the environment decides everywhere else.
ARG INDEXABLE=false
RUN apk add --no-cache nginx \
 && mkdir -p /srv/runtime \
 && chown node:node /srv/runtime
# The renderer is TypeScript run by Node's type stripping, which Node refuses inside a real
# node_modules, so it runs from a copy of the package's sources.
COPY --from=build /repo/packages/config/src /opt/config/src
COPY deploy/app/package.json /opt/config/package.json
COPY deploy/app/nginx.conf /etc/nginx/nginx.conf
COPY deploy/app/headers.conf /etc/nginx/headers.conf
COPY deploy/app/entrypoint.sh /entrypoint.sh
COPY --from=build /repo/apps/${APP}/dist /srv/www
ENV OPENDATAHUB_INDEXABLE=${INDEXABLE}
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["/entrypoint.sh"]
