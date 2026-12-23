# One of the three apps. Build from the repository root:
#   docker build -f apps/app.Dockerfile --build-arg APP=kitchen .
FROM node:24-bookworm-slim AS build
ARG APP
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/marketplace/package.json apps/marketplace/
COPY apps/kitchen/package.json apps/kitchen/
COPY apps/admin/package.json apps/admin/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
RUN npm ci --workspace @delica/$APP --include-workspace-root --ignore-scripts
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/$APP apps/$APP
# Next.js writes the addresses into the build, so a change needs a new image.
ARG API_URL=http://api:4000
ARG MARKETPLACE_URL=http://localhost:3000
ARG KITCHEN_URL=http://localhost:3001
ARG ADMIN_URL=http://localhost:3002
ENV API_URL=$API_URL MARKETPLACE_URL=$MARKETPLACE_URL KITCHEN_URL=$KITCHEN_URL ADMIN_URL=$ADMIN_URL
RUN npm run build --workspace @delica/$APP

FROM node:24-bookworm-slim AS run
ARG APP
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 APP=$APP
COPY --from=build --chown=node:node /app/apps/$APP/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/$APP/.next/static apps/$APP/.next/static
COPY --from=build --chown=node:node /app/apps/$APP/public apps/$APP/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/offline').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["sh", "-c", "exec node apps/$APP/server.js"]
