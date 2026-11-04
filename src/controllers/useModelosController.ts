import { useEffect, useState } from 'react';
import { cargarModelos, modelosLocales } from '../services/modelosApi';

export type EstadoModelos = 'sin-marca' | 'cargando' | 'listo';

/** Catálogo de modelos de la marca elegida (solo se consulta con una marca ya validada). */
export function useModelosController(marca: string | null) {
  const [modelos, setModelos] = useState<string[]>([]);
  const [estado, setEstado] = useState<EstadoModelos>('sin-marca');
  const [enLinea, setEnLinea] = useState(false);

  useEffect(() => {
    if (!marca) {
      setModelos([]);
      setEstado('sin-marca');
      return;
    }
    let cancelado = false;
    // La lista local se muestra de inmediato mientras responde la API.
    setModelos(modelosLocales(marca));
    setEstado('cargando');
    cargarModelos(marca)
      .then(res => {
        if (cancelado) return;
        setModelos(res.modelos);
        setEnLinea(res.enLinea);
      })
      .finally(() => {
        if (!cancelado) setEstado('listo');
      });
    return () => {
      cancelado = true;
    };
  }, [marca]);

  return { modelos, estado, enLinea };
}
