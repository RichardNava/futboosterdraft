/**
 * Selector de escudos (spec 011, US1; contracts/ui.md §3): primero el elegido y los disponibles; después los
 * bloqueados, con candado y «Ver en la tienda». Los invitados solo ven los gratuitos. Se usa en «Mi perfil» y en la
 * Alineación. Rejilla con desplazamiento propio (Principio XI) y flechas para moverse entre escudos.
 */
import type { Cosmetico } from '@fbd/protocol';
import type { KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { useCatalogoCosmeticos } from '../estado/cosmeticos';
import { urlEscudo } from './chapa';
import { Icono } from './Icono';

interface Props {
  /** Escudo mostrado como elegido. */
  elegido: string | null;
  onElegir: (id: string) => void;
  /** Sin cuenta registrada: solo los gratuitos, sin bloqueados. */
  invitado?: boolean;
  desactivado?: boolean;
  etiqueta?: string;
  /** Carrusel encendido (spec 019, ronda 3): se marcan varios en lugar de elegir uno. */
  carrusel?: Marcado;
}

/** Marcados de un carrusel y cómo cambiarlos. */
export interface Marcado {
  marcados: readonly string[];
  onMarcar: (marcados: string[]) => void;
}

/** Atributos de una opción: casilla si hay carrusel, botón pulsado si no. */
export function propsOpcion(id: string, elegido: boolean, carrusel: Marcado | undefined, elegir: () => void) {
  if (!carrusel) return { 'aria-pressed': elegido, onClick: elegir };
  const marcado = carrusel.marcados.includes(id);
  return {
    role: 'checkbox',
    'aria-checked': marcado,
    onClick: () => carrusel.onMarcar(marcado ? carrusel.marcados.filter((x) => x !== id) : [...carrusel.marcados, id]),
  } as const;
}

/** Interruptor «Carrusel» de un tipo de cosmético (el mismo que el de los sobres). */
export function InterruptorCarrusel({ activo, onCambiar, desactivado = false, nombre }: { activo: boolean; onCambiar: (activo: boolean) => void; desactivado?: boolean; nombre: string }) {
  return (
    <>
      <label className="interruptor">
        <input type="checkbox" role="switch" checked={activo} disabled={desactivado} onChange={(e) => onCambiar(e.target.checked)} aria-label={`Carrusel de ${nombre}`} />
        Carrusel
      </label>
      {activo && <p className="nota">Cada partida nueva usa uno de los marcados, sin repetirse hasta pasar por todos. Marca al menos dos.</p>}
    </>
  );
}

/** Disponibles (con el elegido primero) y bloqueados, en el orden del catálogo. */
export function ordenarCosmeticos(lista: readonly Cosmetico[], elegido: string | null, invitado: boolean) {
  const disponible = (c: Cosmetico) => c.gratuito || c.poseido === true;
  const disponibles = lista.filter(disponible);
  return {
    disponibles: [...disponibles.filter((c) => c.id === elegido), ...disponibles.filter((c) => c.id !== elegido)],
    bloqueados: invitado ? [] : lista.filter((c) => !disponible(c)),
  };
}

/** Flechas: mueven el foco al escudo anterior o siguiente de la rejilla (Enter y espacio eligen, como en un botón). */
export function moverFoco(e: KeyboardEvent<HTMLElement>): void {
  const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!delta) return;
  const botones = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-cosmetico]')];
  const i = botones.indexOf(document.activeElement as HTMLButtonElement);
  const siguiente = botones[Math.min(botones.length - 1, Math.max(0, i + delta))];
  if (siguiente) {
    e.preventDefault();
    siguiente.focus();
  }
}

/** Selector de escudo entre los que tiene la cuenta. */
export function SelectorEscudo({ elegido, onElegir, invitado = false, desactivado = false, etiqueta = 'Escudo', carrusel }: Props) {
  const { catalogo, error } = useCatalogoCosmeticos();
  if (error && !catalogo) return <p className="nota">No se han podido cargar los escudos.</p>;
  if (!catalogo) return <p className="nota">Cargando escudos…</p>;
  const { disponibles, bloqueados } = ordenarCosmeticos(
    catalogo.cosmeticos.filter((c) => c.tipo === 'escudo'),
    carrusel ? null : elegido,
    invitado,
  );
  return (
    <div className="selector-cosmeticos selector-escudos" role="group" aria-label={etiqueta} onKeyDown={moverFoco}>
      <ul className="rejilla-cosmeticos">
        {disponibles.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className="opcion-cosmetico"
              data-cosmetico={c.id}
              {...propsOpcion(c.id, c.id === elegido, carrusel, () => onElegir(c.id))}
              aria-label={c.nombre}
              title={c.nombre}
              data-ayuda={c.nombre}
              disabled={desactivado}
            >
              <img src={urlEscudo(c.id, 256)} alt="" width={64} height={64} loading="lazy" />
            </button>
          </li>
        ))}
        {bloqueados.map((c) => (
          <li key={c.id} className="cosmetico-bloqueado">
            <span className="opcion-cosmetico" data-cosmetico={c.id} data-ayuda={`${c.nombre}: bloqueado`} title={`${c.nombre}: bloqueado`}>
              <img src={urlEscudo(c.id, 256)} alt={`${c.nombre} (bloqueado)`} width={64} height={64} loading="lazy" />
              <Icono nombre="candado" etiqueta="Bloqueado" className="candado" />
            </span>
          </li>
        ))}
      </ul>
      {bloqueados.length > 0 && (
        <Link className="enlace-tienda" to="/tienda#escudos">
          Ver en la tienda
        </Link>
      )}
    </div>
  );
}
