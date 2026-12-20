FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/

FROM base AS migrate
RUN npm ci --workspace @stockflow/backend
COPY backend backend
WORKDIR /app/backend
RUN DATABASE_URL=postgresql://build@localhost/build ../node_modules/.bin/prisma generate
USER node
CMD ["../node_modules/.bin/prisma","migrate","deploy"]

FROM base AS runtime
RUN npm ci --omit=dev --workspace @stockflow/backend
COPY --from=migrate /app/backend /app/backend
ENV NODE_ENV=production
USER node
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:3000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","backend/src/server.js"]
