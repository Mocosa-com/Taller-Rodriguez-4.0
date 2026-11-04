import React, { useState } from 'react';
import { useModelosController } from '../controllers/useModelosController';
import { buscarModelo, normalizarModelo } from '../models/modelosModel';

interface ModeloInputProps {
  /** Marca ya validada (nombre oficial) o null si aún no hay una marca válida. */
  marca: string | null;
  value: string;
  onChange: (modelo: string) => void;
  className: string;
  id?: string;
}

/** Campo de modelo con autocompletado según la marca elegida (NHTSA + lista local). */
export function ModeloInput({ marca, value, onChange, className, id }: ModeloInputProps) {
  const { modelos, estado, enLinea } = useModelosController(marca);
  const [abierto, setAbierto] = useState(false);

  const clave = normalizarModelo(value);
  const sugerencias = (clave ? modelos.filter(m => normalizarModelo(m).includes(clave)) : modelos).slice(0, 10);
  const enCatalogo = value.trim() ? buscarModelo(value, modelos) : undefined;
  // Solo se advierte cuando lo escrito no coincide con ningún modelo (ni parcialmente).
  const fueraDeCatalogo = Boolean(marca && value.trim() && !enCatalogo && sugerencias.length === 0);

  const ayuda = !marca
    ? 'Elija primero la marca para ver sus modelos.'
    : estado === 'cargando' && modelos.length === 0
      ? 'Cargando modelos…'
      : fueraDeCatalogo
        ? 'Modelo fuera del catálogo: se guardará tal como lo escribió.'
        : `${modelos.length} modelos de ${marca}${enLinea ? ' (catálogo NHTSA + local)' : ' (lista local)'}.`;

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        required
        autoComplete="off"
        maxLength={100}
        value={value}
        onChange={(e) => { onChange(e.target.value); setAbierto(true); }}
        onFocus={() => setAbierto(true)}
        onBlur={() => {
          // Si coincide con el catálogo se guarda con su nombre oficial ("crv" -> "CR-V").
          if (enCatalogo && enCatalogo !== value) onChange(enCatalogo);
          window.setTimeout(() => setAbierto(false), 120);
        }}
        placeholder={marca ? `Ej. ${modelos[0] ?? 'Modelo'}` : 'Elija la marca primero'}
        aria-autocomplete="list"
        className={className}
      />
      {abierto && marca && sugerencias.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-800 bg-slate-900 p-1 shadow-xl">
          {sugerencias.map(modelo => (
            <button
              key={modelo}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onChange(modelo); setAbierto(false); }}
              className="block w-full rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-violet-50 hover:text-violet-700 cursor-pointer"
            >
              {modelo}
            </button>
          ))}
        </div>
      )}
      <p className={`mt-1.5 text-[10px] ${fueraDeCatalogo ? 'text-amber-700' : 'text-slate-500'}`}>{ayuda}</p>
    </div>
  );
}
