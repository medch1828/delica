# Build from the repository root: docker build -f apps/api/Dockerfile .
FROM node:24-bookworm-slim AS base
# Prisma's migration tool needs OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
COPY apps/marketplace/package.json apps/marketplace/
COPY apps/kitchen/package.json apps/kitchen/
COPY apps/admin/package.json apps/admin/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/

FROM base AS build
RUN npm ci --workspace @delica/api --ignore-scripts && npm exec --workspace @delica/api -- prisma generate
COPY apps/api apps/api
COPY packages/shared packages/shared
RUN npm run build --workspace @delica/api

FROM base AS run
ENV NODE_ENV=production
# The engine script downloads the migration tool now, so the running container never has to.
RUN npm ci --workspace @delica/api --omit=dev --ignore-scripts && node node_modules/@prisma/engines/scripts/postinstall.js && npm cache clean --force
COPY --from=build /app/apps/api/dist apps/api/dist
RUN mkdir -p /data/uploads && chown node:node /data/uploads
ENV UPLOAD_DIR=/data/uploads API_PORT=4000
WORKDIR /app/apps/api
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.API_PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--enable-source-maps", "dist/server.js"]
