# Despliegue en VPS (Contabo)

Todo corre con Docker Compose en un solo servidor:

```
Internet ──443/80──> web (Caddy: HTTPS + SPA) ──/api──> api (NestJS) ──> postgres
                                         red interna de Docker, sin puertos públicos
```

Solo Caddy publica puertos. PostgreSQL y la API **no** son accesibles desde Internet.

## 1. Preparar el servidor (una sola vez)

Ubuntu 22.04/24.04, como root:

```bash
apt update && apt upgrade -y
adduser deploy && usermod -aG sudo deploy
# Copie su llave SSH a /home/deploy/.ssh/authorized_keys y luego desactive el acceso por contraseña y de root:
#   /etc/ssh/sshd_config -> PasswordAuthentication no, PermitRootLogin no ; systemctl restart ssh
apt install -y ufw fail2ban unattended-upgrades
ufw default deny incoming && ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp && ufw enable
dpkg-reconfigure -plow unattended-upgrades     # parches de seguridad automáticos
curl -fsSL https://get.docker.com | sh && usermod -aG docker deploy
```

Apunte el DNS de su dominio (registro A) a la IP del VPS antes de seguir.

## 2. Subir el proyecto

```bash
sudo mkdir -p /opt/taller-rodriguez && sudo chown deploy: /opt/taller-rodriguez
git clone <su-repositorio> /opt/taller-rodriguez
cd /opt/taller-rodriguez
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production        # dominio, correo, y genere los secretos:
#   openssl rand -hex 24        -> POSTGRES_PASSWORD
#   openssl rand -base64 48     -> JWT_ACCESS_SECRET
```

## 3. Arrancar

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.production ps     # los 3 servicios "healthy"
```

Las migraciones de base de datos se aplican solas al iniciar la API. Caddy obtiene el certificado HTTPS automáticamente.

## 4. Crear el primer Súper Usuario

No hay usuarios ni contraseñas por defecto en producción:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec \
  -e ADMIN_DUI=01234567-8 -e ADMIN_NAME="Nombre Apellido" -e ADMIN_PASSWORD='UnaClaveLarga2026' \
  api node dist/cli/create-admin.js
history -c   # borra la contraseña del historial de la terminal
```

El mismo comando sirve para recuperar el acceso si se olvida la contraseña del Súper Usuario. Los demás empleados se crean desde **Personal & Empleados**.

## 5. Respaldos (obligatorio)

```bash
sh scripts/backup.sh                      # prueba manual
crontab -e                                # respaldo diario 2:30 a.m.
30 2 * * * cd /opt/taller-rodriguez && sh scripts/backup.sh >> backups/backup.log 2>&1
```

Copie `backups/` **fuera** del VPS (otro servidor, Google Drive con rclone, etc.). Un respaldo que solo está en el mismo servidor no protege ante pérdida del VPS. Pruebe restaurar al menos una vez al mes (comando al final de `scripts/backup.sh`).

## 6. Actualizar a una nueva versión

```bash
cd /opt/taller-rodriguez
sh scripts/backup.sh
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker image prune -f
```

## Operación

- Logs: `docker compose -f docker-compose.prod.yml logs -f api` (rotan solos, máx. 50 MB por servicio).
- Estado: `https://su-dominio/api/v1/health/ready` responde `{"status":"ok"}` si la API y la base de datos funcionan.
- Nunca publique el puerto de PostgreSQL ni ejecute `npm run prisma:seed` en producción (está bloqueado).
- Si cambia `JWT_ACCESS_SECRET`, todas las sesiones se cierran (útil si sospecha una filtración).

## Antes de emitir comprobantes fiscales legales

El sistema emite facturas internas con correlativo `FAC-000001`. Para facturación electrónica oficial (DTE) en El Salvador debe integrarse con el Ministerio de Hacienda o un proveedor autorizado; consulte los requisitos vigentes.
