FROM node:24-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund
COPY web/frontend/ web/frontend/
RUN npm run build:web

FROM node:24-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
    && mkdir -p web/data \
    && chown node:node web/data
COPY web/backend/ web/backend/
COPY --from=build /app/web/frontend/dist/ web/frontend/dist/

USER node
EXPOSE 3000
CMD ["node", "web/backend/server.mjs"]
