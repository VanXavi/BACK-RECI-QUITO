# syntax=docker/dockerfile:1
# 1) Panel de administración (React + Vite) → admin/dist
FROM oven/bun:1 AS admin-build
WORKDIR /admin
COPY admin/package.json admin/bun.lock ./
RUN bun install --frozen-lockfile
COPY admin/ ./
RUN bun run build

# 2) API (NestJS + SWC)
FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build
RUN bun install --frozen-lockfile --production --ignore-scripts

# 3) Imagen final
FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/src/core/database/migrations ./src/core/database/migrations
COPY --from=admin-build --chown=node:node /admin/dist ./admin/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Migra, siembra datos iniciales y arranca. SIGTERM llega a node (exec) → cierre ordenado.
# El seed solo CREA lo que falta (estaciones por `code`, recompensas si la tabla está vacía): nunca pisa lo que un admin editó.
# SEED_ON_START=false lo omite.
CMD ["sh", "-c", "node dist/core/database/migrate.js && { [ \"$SEED_ON_START\" = \"false\" ] || node dist/core/database/seed.js; } && exec node dist/main.js"]
