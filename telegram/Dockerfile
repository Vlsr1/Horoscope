FROM node:24-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY telegram/src/ telegram/src/

USER node
CMD ["node", "telegram/src/start.mjs"]
