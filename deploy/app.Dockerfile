# One image per app, for local, test and prod: the build of apps/<APP> served by nginx, with
# /config.js and /robots.txt written from the environment each time the container starts.
#
#   docker build -f deploy/app.Dockerfile --build-arg APP=console -t opendatahub-console .
#
# The design system is a release of opendatahub-vue-design that pnpm fetches from GitHub as a
# tarball; the dashboard widgets the console serves under /widgets/ are built from packages/widgets.
#
# PREVIOUS_IMAGE and RELEASED_IMAGE name the images of the same app that run in test and in
# production (frontend-app.yml passes them). Their own /assets/ are carried into /srv/previous/assets,
# so a page or chunk of the release a rollout replaces still finds its chunks on the new pods. Only
# their own assets are carried, never what they carried in turn, which bounds an image to its own
# release and those two. Unset, nothing is carried.

ARG NODE_IMAGE=docker.io/library/node:22.23-alpine
ARG PREVIOUS_IMAGE=no-previous-release
ARG RELEASED_IMAGE=no-previous-release

FROM scratch AS no-previous-release
WORKDIR /srv/www/assets

FROM ${PREVIOUS_IMAGE} AS previous
FROM ${RELEASED_IMAGE} AS released

FROM ${NODE_IMAGE} AS build
ARG APP
RUN corepack enable
WORKDIR /repo
COPY . .
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile
# The console serves widget files by the hash its committed catalogue pins; an image whose built
# widgets differ from packages/widgets/catalogue.json, or that catalogue from the console's, is not built.
RUN if [ "$APP" = "console" ]; then pnpm exec turbo run catalogue:check --filter="@opendatahub/console..."; fi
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
# A hashed name stands for one content, so a file both images hold is the same file.
COPY --from=released /srv/www/assets /srv/previous/assets
COPY --from=previous /srv/www/assets /srv/previous/assets
COPY --from=build /repo/apps/${APP}/dist /srv/www
ENV OPENDATAHUB_INDEXABLE=${INDEXABLE}
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["/entrypoint.sh"]
