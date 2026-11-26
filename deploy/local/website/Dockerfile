# The Open Data Hub website (Hugo) with the checkout of opendatahub-website as the build context `site`
# (WEBSITE_SRC). Hugo is the version of that repository's docker/dockerfile-hugo.
FROM docker.io/library/alpine:3.22
ARG HUGO_VERSION=0.83.1
RUN wget -q -O /tmp/hugo.tgz "https://github.com/gohugoio/hugo/releases/download/v${HUGO_VERSION}/hugo_${HUGO_VERSION}_Linux-64bit.tar.gz" \
 && tar -xzf /tmp/hugo.tgz -C /usr/local/bin hugo \
 && rm /tmp/hugo.tgz
COPY --from=site src /site/src
WORKDIR /site
USER 1000:1000
EXPOSE 1313
CMD ["sh", "-c", "exec hugo server -s src --environment local --bind 0.0.0.0 --port 1313 --baseURL http://website.localhost:8800/ --appendPort=false --disableLiveReload --watch=false"]
