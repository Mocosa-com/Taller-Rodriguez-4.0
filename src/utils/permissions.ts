import type { ActiveView } from '../components/Sidebar';
import type { Usuario } from '../types';

// Refleja la matriz de roles del backend. Ocultar botones es solo comodidad:
// la autorización real se valida en el servidor en cada petición.
export const isManagement = (user: Usuario) => user.cargo === 'Súper Usuario' || user.cargo === 'Administrador';
export const isFrontDesk = (user: Usuario) => isManagement(user) || user.cargo === 'Recepcionista';
export const isSuperUser = (user: Usuario) => user.cargo === 'Súper Usuario';

const FRONT_DESK_VIEWS: ActiveView[] = ['caja', 'facturacion', 'reportes'];
const MANAGEMENT_VIEWS: ActiveView[] = ['empleados'];

export function canView(user: Usuario, view: ActiveView): boolean {
  if (MANAGEMENT_VIEWS.includes(view)) return isManagement(user);
  if (FRONT_DESK_VIEWS.includes(view)) return isFrontDesk(user);
  return true;
}
