# Taller Rodríguez

Sistema de gestión para taller mecánico: vehículos y órdenes de trabajo, clientes, inventario, proveedores, ofertas, facturación con IVA, caja por turnos, empleados, nómina y vacaciones.

- **Frontend**: React 19 + Vite + Tailwind (esta carpeta).
- **Backend**: NestJS + Fastify + Prisma + PostgreSQL (`backend/`).
- **Producción**: Docker Compose con Caddy (HTTPS automático). Ver [DEPLOY.md](DEPLOY.md).

## Desarrollo local

Requisitos: Node.js 22+ y Docker Desktop.

```bash
# 1. Base de datos y API
cd backend
cp .env.example .env
npm install
docker compose up -d          # PostgreSQL en 127.0.0.1:5433
npx prisma migrate deploy
npm run prisma:seed           # usuario de prueba 00000000-0 / TallerLocal2026!
npm run start:dev             # API en http://localhost:3001/api/v1 (Swagger en /docs)

# 2. Frontend (otra terminal, en la raíz)
npm install
npm run dev                   # http://localhost:3000 (redirige /api al backend)
```

Comandos de calidad:

```bash
npm run lint                  # frontend: TypeScript
npm run build                 # frontend: build de producción
cd backend && npm run lint && npm test && npm run build
node test/api-smoke.mjs       # pruebas E2E contra la API local (requiere el seed)
```

## Seguridad y reglas de negocio

- Toda la información vive en PostgreSQL; el navegador no guarda datos del negocio ni tokens.
- Sesión: token de acceso de 15 min en memoria + cookie `HttpOnly`/`SameSite=Strict` de renovación (rotativa, revocable).
- Contraseñas con Argon2id; bloqueo de 15 min tras 5 intentos fallidos y límite de intentos por IP.
- Precios, descuentos, IVA, stock y caja se calculan **solo en el servidor**, en una transacción.
- Permisos por rol validados en el backend en cada petición:

| Acción | Súper Usuario | Administrador | Recepcionista | Mecánico |
|---|:-:|:-:|:-:|:-:|
| Ver clientes, vehículos, inventario, proveedores, ofertas | ✔ | ✔ | ✔ | ✔ |
| Estado, diagnóstico y trabajos de vehículos | ✔ | ✔ | ✔ | ✔ |
| Crear/editar clientes, vehículos, productos, proveedores, ajustes de stock | ✔ | ✔ | ✔ | |
| Caja, facturación y reportes de ventas | ✔ | ✔ | ✔ | |
| Anular facturas, eliminar registros, ofertas | ✔ | ✔ | | |
| Empleados, nómina, vacaciones, reportes de personal | ✔ | ✔ | | |
| Asignar cargos Administrador/Súper Usuario, cambiar contraseñas ajenas | ✔ | | | |

## Arquitectura del frontend

- `src/api.ts`: cliente HTTP, sesión y mapeo entre la API y los modelos de la interfaz.
- `src/controllers/`: hooks de estado (sesión, catálogo de marcas).
- `src/models/`: reglas puras (validación de marcas).
- `src/utils/`: permisos, fechas, vista previa de totales y PDF de factura.
- `src/components/` y `src/views/`: pantallas.
- `src/App.tsx`: carga de datos y acciones contra la API.
