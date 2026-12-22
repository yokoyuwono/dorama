# KilatAds AI — local Docker image (Next.js standalone + SQLite + FFmpeg)
# Ubuntu 24.04 base (FFmpeg with libass, espeak-ng) + the official Node 22 binary.
FROM node:22-bookworm-slim AS node

FROM ubuntu:24.04 AS base
ENV DEBIAN_FRONTEND=noninteractive NEXT_TELEMETRY_DISABLED=1
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
# Optional extra CA certificates (corporate TLS proxy): drop *.crt files into docker/certs/.
COPY docker/certs/ /usr/local/share/ca-certificates/extra/
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && update-ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt
WORKDIR /app

# ---- dependencies (build tools only used if a native prebuild is missing)
FROM base AS deps
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
# background removal runs on CPU; skip the large CUDA download
ENV ONNXRUNTIME_NODE_INSTALL=skip
RUN npm ci

# ---- build
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---- media runtime: FFmpeg (libass subtitles), espeak-ng (mock Indonesian voiceover), fonts
FROM base AS media
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg espeak-ng fonts-dejavu-core \
 && rm -rf /var/lib/apt/lists/*

# ---- web app (in-process render worker when QUEUE_DRIVER=db)
FROM media AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/config ./config
RUN mkdir -p /app/data /app/public/uploads /app/public/outputs
VOLUME ["/app/data", "/app/public/uploads", "/app/public/outputs"]
EXPOSE 3000
CMD ["node", "server.js"]

# ---- standalone worker (BullMQ consumer): `docker compose --profile bullmq up`
FROM media AS worker
ENV NODE_ENV=production
COPY --from=build /app ./
CMD ["npm", "run", "worker"]
