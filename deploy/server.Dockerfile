# Signaling server image. Built from the repository root:
#   docker build -f deploy/server.Dockerfile .

# --- Stage 1: compile TypeScript --------------------------------------------
FROM node:26-alpine AS build
WORKDIR /app

# Manifests first, so `npm ci` is cached as long as dependencies don't change.
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
RUN npm ci --workspace @remora/server --workspace @remora/shared --include-workspace-root

COPY packages/shared packages/shared
COPY apps/server apps/server
RUN npx tsc -b apps/server

# --- Stage 2: runtime (production dependencies and compiled code only) -------
FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
RUN npm ci --omit=dev --workspace @remora/server --workspace @remora/shared \
  && npm cache clean --force

COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/server/dist apps/server/dist

# Never run as root inside the container.
USER node
EXPOSE 8080
CMD ["node", "apps/server/dist/index.js"]
