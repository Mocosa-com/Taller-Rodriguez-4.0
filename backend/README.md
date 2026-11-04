# Backend Taller Rodriguez

NestJS + Fastify + Prisma + PostgreSQL. La configuracion cambia entre PC y VPS solo mediante variables de entorno (`.env.example`); al arrancar se valida y la API no inicia si falta algo critico (por ejemplo un `JWT_ACCESS_SECRET` corto).

## Ejecutar en local

```bash
cp .env.example .env
npm install
docker compose up -d
npx prisma migrate deploy
npm run prisma:seed        # solo desarrollo: 00000000-0 / TallerLocal2026!
npm run start:dev
```

- API: `http://localhost:3001/api/v1`
- OpenAPI/Swagger (solo fuera de produccion): `http://localhost:3001/docs`
- Salud: `/api/v1/health` (proceso) y `/api/v1/health/ready` (base de datos)

## Calidad

```bash
npm run lint && npm test && npm run build
node test/api-smoke.mjs http://127.0.0.1:3001/api/v1   # 70 pruebas E2E contra la API local con seed
```

## Base de datos

- Esquema: `prisma/schema.prisma`. Reglas que Prisma no modela (CHECK de montos y stock no negativo, una sola caja abierta, secuencia de facturas) estan en `prisma/migrations/0002_hardening/migration.sql`.
- Cambios de esquema en desarrollo: `npx prisma migrate dev --name descripcion`.
- En el VPS las migraciones se aplican solas al iniciar el contenedor (`prisma migrate deploy`).

## Endpoints

| Modulo | Rutas |
|---|---|
| Sesion | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET/PATCH /auth/me`, `PATCH /auth/me/password` |
| Empleados | `GET/POST /users`, `PATCH/DELETE /users/:id` |
| Clientes | `GET/POST /customers`, `GET/PATCH/DELETE /customers/:id` |
| Vehiculos | `GET/POST /vehicles`, `GET/PATCH /vehicles/:id`, `POST /vehicles/:id/deliver`, `POST /vehicles/:id/tasks`, `DELETE /vehicles/:id/tasks/:taskId` |
| Inventario | `GET/POST /products`, `GET/PATCH/DELETE /products/:id`, `POST /products/:id/stock-adjustments` |
| Proveedores | `GET/POST /suppliers`, `PATCH/DELETE /suppliers/:id` |
| Ofertas | `GET/POST /offers`, `PATCH/DELETE /offers/:id` |
| Caja | `GET /cash/active`, `GET /cash/shifts`, `POST /cash/shifts`, `POST /cash/shifts/:id/close` |
| Facturacion | `GET /invoices?from=AAAA-MM-DD&to=`, `GET /invoices/:id`, `POST /invoices`, `POST /invoices/:id/annul` |
| Personal | `GET/POST /reports`, `DELETE /reports/:id`, `GET/POST /salary-payments`, `GET/POST /vacations`, `PATCH /vacations/:id/status`, `DELETE /vacations/:id` |
| Dashboard | `GET /dashboard/summary` |

La emision de factura es una sola transaccion: valida caja abierta, cliente (NIT/NRC para Credito Fiscal), vehiculo del cliente, productos, oferta vigente y stock; calcula descuentos e IVA en el servidor; descuenta inventario de forma atomica (nunca negativo); registra movimientos y auditoria; y suma al efectivo esperado del turno. La anulacion es idempotente y revierte inventario y caja.

Las acciones sensibles (inicios de sesion, facturas, anulaciones, caja, precios, inventario, empleados) quedan en la tabla `AuditLog`.

## Produccion

Ver `../DEPLOY.md`. Primer usuario: `node dist/cli/create-admin.js` con `ADMIN_DUI`, `ADMIN_NAME` y `ADMIN_PASSWORD`.
