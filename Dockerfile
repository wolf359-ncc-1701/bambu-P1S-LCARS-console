FROM --platform=$BUILDPLATFORM node:24-alpine AS builder
WORKDIR /app
ARG TAG_NAME=unknown
ENV TAG_NAME=$TAG_NAME

COPY package*.json ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json
COPY packages/printer-api/package.json ./packages/printer-api/package.json
RUN npm ci

COPY . .
RUN npm run build

# Node 22 also publishes the arm/v7 variant used by our Raspberry Pi image.
FROM node:22-alpine AS runner
WORKDIR /app

LABEL org.opencontainers.image.source="https://github.com/wolf359-ncc-1701/bambu-P1S-LCARS-console"
LABEL org.opencontainers.image.description="Control screen software for the Bambu Lab P1 series upgrade kit."
LABEL org.opencontainers.image.licenses="MIT"

COPY package*.json ./
COPY backend/package.json ./backend/package.json
RUN npm ci --omit=dev --workspace backend --include-workspace-root=false \
  && npm cache clean --force

COPY --from=builder /app/dist ./dist

ENV PORT=8888
EXPOSE 8888
CMD ["node", "dist/server/index.js"]
