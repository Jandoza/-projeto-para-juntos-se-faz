FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:22-alpine AS api
WORKDIR /api
RUN apk add --no-cache python3 make g++
COPY backend/package*.json ./
RUN npm ci
COPY backend/tsconfig*.json ./
COPY backend/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3333 \
    STATIC_DIR=/app/public \
    DATABASE_PATH=/app/data/projeto.db
COPY --from=api /api/node_modules ./node_modules
COPY --from=api /api/dist ./dist
COPY --from=api /api/package.json ./
COPY --from=web /web/dist ./public
RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 3333
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD wget -qO- http://localhost:${PORT}/api/health || exit 1
CMD ["node", "dist/server.js"]
