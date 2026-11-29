# The Open Data Hub Databrowser (opendatahub-databrowser, app in databrowser/) with the checkout as the
# build context `src` (DATABROWSER_SRC), built by Vite with the VITE_APP_* values of the compose service
# and served by the nginx configuration of the repository's own image (history fallback).
# The databrowser links the design system as file:../../opendatahub-design/packages/ui, which is not
# published yet: it is built from its own checkout (DESIGN_SRC) at the path that link names. This stage
# goes once the package is published and the databrowser depends on a version.
FROM docker.io/library/node:26-alpine AS design-build
WORKDIR /opendatahub-design
COPY --from=design package.json package-lock.json ./
COPY --from=design apps/dashboard/package.json apps/dashboard/
COPY --from=design apps/platform/package.json apps/platform/
COPY --from=design apps/showcase/package.json apps/showcase/
COPY --from=design packages/widgets/package.json packages/widgets/
COPY --from=design packages/ui/package.json packages/ui/
RUN npm ci -w packages/ui --ignore-scripts --no-audit --no-fund
COPY --from=design packages/ui/src packages/ui/src
COPY --from=design packages/ui/tailwind packages/ui/tailwind
COPY --from=design ["packages/ui/tsconfig.json", "packages/ui/vite.config.ts", "packages/ui/postcss.config.cjs", "packages/ui/tailwind.config.cjs", "packages/ui/"]
RUN npm run build -w packages/ui

FROM docker.io/library/node:26-alpine AS build
WORKDIR /src/databrowser
COPY --from=design-build /opendatahub-design/packages/ui /opendatahub-design/packages/ui
COPY --from=src databrowser/package.json databrowser/package-lock.json databrowser/.npmrc ./
RUN npm ci --ignore-scripts --no-audit --no-fund
# Only what the build reads: the checkout's node_modules and dist stay out of the image.
COPY --from=src databrowser/index.html databrowser/vite.config*.ts databrowser/tsconfig*.json ./
COPY --from=src databrowser/src ./src
COPY --from=src databrowser/public ./public

ARG VITE_APP_KEYCLOAK_URL
ARG VITE_APP_KEYCLOAK_REALM
ARG VITE_APP_KEYCLOAK_CLIENT_ID
ARG VITE_APP_KEYCLOAK_REDIRECT_URI
ARG VITE_APP_IMAGE_UPLOAD_URL
ARG VITE_APP_FILE_UPLOAD_URL
ARG VITE_APP_ODH_LOOKUP_BASE_URL
ARG VITE_APP_ENV_BADGE
ARG VITE_APP_META_ROBOTS
ARG VITE_APP_MAP_STYLE_URL
ARG VITE_APP_CANONICAL_ORIGIN
ARG VITE_APP_CATALOG_API_URL
ARG VITE_APP_CATALOG_TOOL_ID
ARG VITE_APP_CONSOLE_URL
ARG VITE_APP_DISCOVERY_URL
ARG VITE_APP_DATA_API_AUTH
ENV VITE_APP_KEYCLOAK_URL=$VITE_APP_KEYCLOAK_URL \
    VITE_APP_KEYCLOAK_REALM=$VITE_APP_KEYCLOAK_REALM \
    VITE_APP_KEYCLOAK_CLIENT_ID=$VITE_APP_KEYCLOAK_CLIENT_ID \
    VITE_APP_KEYCLOAK_REDIRECT_URI=$VITE_APP_KEYCLOAK_REDIRECT_URI \
    VITE_APP_IMAGE_UPLOAD_URL=$VITE_APP_IMAGE_UPLOAD_URL \
    VITE_APP_FILE_UPLOAD_URL=$VITE_APP_FILE_UPLOAD_URL \
    VITE_APP_ODH_LOOKUP_BASE_URL=$VITE_APP_ODH_LOOKUP_BASE_URL \
    VITE_APP_ENV_BADGE=$VITE_APP_ENV_BADGE \
    VITE_APP_META_ROBOTS=$VITE_APP_META_ROBOTS \
    VITE_APP_MAP_STYLE_URL=$VITE_APP_MAP_STYLE_URL \
    VITE_APP_CANONICAL_ORIGIN=$VITE_APP_CANONICAL_ORIGIN \
    VITE_APP_CATALOG_API_URL=$VITE_APP_CATALOG_API_URL \
    VITE_APP_CATALOG_TOOL_ID=$VITE_APP_CATALOG_TOOL_ID \
    VITE_APP_CONSOLE_URL=$VITE_APP_CONSOLE_URL \
    VITE_APP_DISCOVERY_URL=$VITE_APP_DISCOVERY_URL \
    VITE_APP_DATA_API_AUTH=$VITE_APP_DATA_API_AUTH
RUN npx vite build

FROM docker.io/library/nginx:1.27-alpine
COPY --from=src infrastructure/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/databrowser/dist /usr/share/nginx/html
EXPOSE 80
