# The Open Data Hub Databrowser (opendatahub-databrowser, app in databrowser/) with the checkout as the
# build context `src` (DATABROWSER_SRC), built by Vite with the VITE_APP_* values of the compose service
# and served by the nginx configuration of the repository's own image (history fallback).
FROM docker.io/library/node:26-alpine AS build
WORKDIR /app
COPY --from=src databrowser/package.json databrowser/package-lock.json ./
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
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
