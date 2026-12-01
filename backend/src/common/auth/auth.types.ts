import { UserRole } from '@prisma/client';

export interface AuthUser { id: string; role: UserRole; name: string; }

export const JWT_ISSUER = 'taller-rodriguez-api';
export const JWT_AUDIENCE = 'taller-rodriguez-web';
export const REFRESH_COOKIE = 'tr_refresh';

/** Matriz de permisos por grupo de roles; el backend es la unica fuente de verdad. */
export const ROLE_GROUPS = {
  /** Gestion de personal, nomina, anulaciones, ofertas y eliminaciones. */
  MANAGEMENT: [UserRole.SUPER_USUARIO, UserRole.ADMINISTRADOR],
  /** Atencion al cliente: clientes, vehiculos, caja, facturacion e inventario. */
  FRONT_DESK: [UserRole.SUPER_USUARIO, UserRole.ADMINISTRADOR, UserRole.RECEPCIONISTA],
} as const;

export const isManagement = (role: UserRole) => (ROLE_GROUPS.MANAGEMENT as readonly UserRole[]).includes(role);

/** Descuento manual maximo (%) que puede aplicar cada cargo al facturar. Gerencia no tiene tope. */
export const maxManualDiscount = (role: UserRole, frontDeskMax: number) => (isManagement(role) ? 100 : role === UserRole.RECEPCIONISTA ? frontDeskMax : 0);
