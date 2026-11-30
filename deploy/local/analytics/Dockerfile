# The Open Data Hub Analytics (opendatahub-analytics-v2) with the checkout as the build context `src`
# (ANALYTICS_SRC), built by Vite with the VITE_* values of the compose service and served by the nginx
# configuration of the repository's own image (history fallback).
FROM docker.io/library/node:22-alpine AS build
WORKDIR /app
COPY --from=src package.json yarn.lock ./
RUN yarn install --frozen-lockfile --ignore-scripts --non-interactive
# Only what the build reads: the checkout's node_modules and dist stay out of the image.
COPY --from=src index.html env.d.ts vite.config.ts tsconfig.json postcss.config.js tailwind.config.js ./
COPY --from=src src ./src
COPY --from=src public ./public

ARG VITE_KEYCLOAK_AUTHORIZATION_URI
ARG VITE_ODH_DATA_API_AUTH
ARG VITE_KEYCLOAK_REALM
ARG VITE_KEYCLOAK_CLIENT_ID
ARG VITE_KEYCLOAK_SILENT_CHECK_SSO_REDIRECT_URI
ARG VITE_MAP_STYLE_URL
ARG VITE_ODH_CATALOG_API_URI
ARG VITE_ODH_CONTENT_API_URI
ARG VITE_ODH_DISCOVERY_URI
ARG VITE_ODH_MOBILITY_API_URI
ENV VITE_KEYCLOAK_AUTHORIZATION_URI=$VITE_KEYCLOAK_AUTHORIZATION_URI \
    VITE_ODH_DATA_API_AUTH=$VITE_ODH_DATA_API_AUTH \
    VITE_KEYCLOAK_REALM=$VITE_KEYCLOAK_REALM \
    VITE_KEYCLOAK_CLIENT_ID=$VITE_KEYCLOAK_CLIENT_ID \
    VITE_KEYCLOAK_SILENT_CHECK_SSO_REDIRECT_URI=$VITE_KEYCLOAK_SILENT_CHECK_SSO_REDIRECT_URI \
    VITE_MAP_STYLE_URL=$VITE_MAP_STYLE_URL \
    VITE_ODH_CATALOG_API_URI=$VITE_ODH_CATALOG_API_URI \
    VITE_ODH_CONTENT_API_URI=$VITE_ODH_CONTENT_API_URI \
    VITE_ODH_DISCOVERY_URI=$VITE_ODH_DISCOVERY_URI \
    VITE_ODH_MOBILITY_API_URI=$VITE_ODH_MOBILITY_API_URI
RUN yarn build-only

FROM docker.io/library/nginx:1.27-alpine
COPY --from=src infrastructure/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
