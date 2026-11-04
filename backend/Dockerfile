FROM node:24-alpine AS build
WORKDIR /app
# Prisma necesita OpenSSL en Alpine para su motor de consultas.
RUN apk add --no-cache openssl
COPY package*.json ./
RUN npm ci
COPY . .
# Se genera el cliente de Prisma y luego se quitan dependencias de desarrollo
# conservando el cliente generado (node_modules/.prisma).
RUN npx prisma generate && npm run build && npm prune --omit=dev && npm cache clean --force

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl tini
COPY --from=build --chown=node:node /app/package*.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma
# Nunca se ejecuta como root dentro del contenedor.
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 CMD wget -qO- http://127.0.0.1:3001/api/v1/health/ready > /dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
# Aplica migraciones pendientes antes de arrancar (idempotente).
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
