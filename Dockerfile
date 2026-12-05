# The Alpine v3.24 package indexes (the nginx base's branch). The production stage's
# `apk upgrade` mounts them, so the layer cache (CI's GitHub Actions cache) re-runs the upgrade
# whenever Alpine publishes new packages, instead of serving an upgrade from before the fix.
# Keep the branch in step with the nginx base image's /etc/alpine-release.
FROM scratch AS apk-index
ADD https://dl-cdn.alpinelinux.org/alpine/v3.24/main/x86_64/APKINDEX.tar.gz /main/
ADD https://dl-cdn.alpinelinux.org/alpine/v3.24/community/x86_64/APKINDEX.tar.gz /community/

FROM node:22@sha256:7c400d78797d8cbe3f6bb21d2227b86af4cd24b0014cc9f62ff989cc16de988e AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# production stage
FROM nginx:stable-alpine@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3 AS production
# image-scan:os-patches begin
# Managed by compliance-framework/workflows image-scan (docs/image-scan.md#os-package-patches); removed once the base image ships the fixes.
RUN apk upgrade --no-cache busybox busybox-binsh libcrypto3 libssl3 libxml2 ssl_client zlib
# image-scan:os-patches end
# Pick up Alpine package fixes the nginx base image hasn't been rebuilt with yet. Mounting the
# apk-index stage ties this layer's cache key to the Alpine package indexes, so it re-runs when
# Alpine publishes new packages. The mount is not part of the image.
RUN --mount=type=bind,from=apk-index,target=/tmp/apk-index apk upgrade --no-cache
WORKDIR /app
COPY --from=build /app/dist /app
COPY deployment/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

# Default to production build
FROM production
