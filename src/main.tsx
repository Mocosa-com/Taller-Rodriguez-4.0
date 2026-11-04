import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Versiones anteriores guardaban en el navegador el token de sesión y copias de datos del negocio
// (empleados, facturas, nómina). Se eliminan: ahora todo vive en el servidor.
try {
  Object.keys(localStorage)
    .filter((key) => key === 'taller_access_token' || (key.startsWith('taller_') && key !== 'taller_marcas_cache_v1' && key !== 'taller_modelos_cache_v1'))
    .forEach((key) => localStorage.removeItem(key));
} catch {
  /* almacenamiento bloqueado: no hay nada que limpiar */
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
