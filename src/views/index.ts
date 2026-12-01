import { lazy } from 'react';

// Navegación y portada se cargan de inmediato; cada módulo pesado se descarga solo al abrirlo.
export { MenuDashboard } from '../components/MenuDashboard';
export { Sidebar, type ActiveView } from '../components/Sidebar';

export const Caja = lazy(() => import('../components/Caja').then(m => ({ default: m.Caja })));
export const Clientes = lazy(() => import('../components/Clientes').then(m => ({ default: m.Clientes })));
export const Dashboard = lazy(() => import('../components/Dashboard').then(m => ({ default: m.Dashboard })));
export const Empleados = lazy(() => import('../components/Empleados').then(m => ({ default: m.Empleados })));
export const Facturacion = lazy(() => import('../components/Facturacion').then(m => ({ default: m.Facturacion })));
export const Inventario = lazy(() => import('../components/Inventario').then(m => ({ default: m.Inventario })));
export const Offers = lazy(() => import('../components/Offers').then(m => ({ default: m.Offers })));
export const PerfilEditar = lazy(() => import('../components/PerfilEditar').then(m => ({ default: m.PerfilEditar })));
export const Proveedores = lazy(() => import('../components/Proveedores').then(m => ({ default: m.Proveedores })));
export const Vehiculos = lazy(() => import('../components/Vehiculos').then(m => ({ default: m.Vehiculos })));
