# Based on https://github.com/iv-org/invidious/blob/master/docker/Dockerfile
FROM crystallang/crystal:1.22.3-alpine AS builder

RUN apk add --no-cache sqlite-static yaml-static libmagic-static esbuild

WORKDIR /patchy

COPY ./shard.yml ./shard.yml
COPY ./shard.lock ./shard.lock
RUN shards install --production

COPY ./src/ ./src/

# Copy public folder to image
COPY ./public/ ./public/
COPY ./locales/ ./locales/

RUN esbuild "./public/-/assets/js/*" --bundle --format=esm --color=false --sourcemap --minify --outdir="./public/-/assets/js-m"

# Passed from CI so the Crystal compile-time macros get the real branch, commit
# and date even when the checkout is in detached HEAD state (e.g. Actions).
# Nothing in the build needs .git, so it is never copied into the context.
ARG CURRENT_BRANCH
ARG CURRENT_COMMIT
ARG CURRENT_VERSION
ARG ASSET_COMMIT
ENV CURRENT_BRANCH=${CURRENT_BRANCH} \
    CURRENT_COMMIT=${CURRENT_COMMIT} \
    CURRENT_VERSION=${CURRENT_VERSION} \
    ASSET_COMMIT=${ASSET_COMMIT}

ARG RELEASE
RUN --mount=type=cache,target=/root/.cache/crystal if [[ "${RELEASE}" == 1 ]] ; then \
  crystal build ./src/patchy.cr \
  --release \
  --static --warnings all -s -p -t -Dpatchy_minified_js; \
  else \
  crystal build ./src/patchy.cr \
  --static --warnings all -s -p -t -Dpatchy_minified_js; \
  fi

FROM git.nadeko.net/fijxu/alpine-stripped-ffmpeg:3.24-ffmpeg-9.0.2@sha256:492c8800233fc567fdaa737bd965295219d23e04e8ea569596826812c5deab8f
# shared-mime-info is required so Crystal is able to guess the mime types
# of uploaded/retrieved files using the file `/etc/mime.types` provided
# by that package.
# This is subject to change with
# https://github.com/crystal-lang/crystal/issues/15763
RUN apk add --no-cache \
  tini \
  mailcap \
  libvpx \
  x264-libs \
  x265-libs \
  aom-libs \
  libwebp \
  libwebpmux \
  libjxl \
  libpng \
  libjpeg \
  file

RUN rm -rf /var/cache/apk/* /tmp/*

WORKDIR /patchy

# Default environment variables for the container.
# storage.db is a DIRECTORY; the app appends /db.sqlite3 itself. Putting the
# filename here makes startup mkdir the existing DB file and exit "File exists".
ENV UPLOADER_STORAGE="{files: /data/files, thumbnails: /data/thumbnails, db: /data/db}"

RUN adduser -u 10000 -S patchy

# World-writable data root so a `user:` override (e.g. 1000:1000) works with
# fresh named volumes. Bind mounts still follow the host directory's owner.
RUN mkdir -p /data && chown -R 10000:10000 /data && chmod 0777 /data

COPY --from=builder --chown=10000:10000 /patchy/patchy /patchy

EXPOSE 8080

USER patchy

ENTRYPOINT ["/sbin/tini", "--"]

CMD [ "/patchy/patchy" ]
