/**
 * Selectores de dorso, marco y césped (spec 019, US6; FR-082; contracts/ui.md), con el patrón de `SelectorEscudo`:
 * primero el elegido y los disponibles; después los bloqueados, con candado y «Ver en la tienda».
 */
import type { Cosmetico } from '@fbd/protocol';
import { Link } from 'react-router';
import { useCatalogoCosmeticos } from '../estado/cosmeticos';
import { estiloDatosCesped } from './aspectoCosmetico';
import { Icono } from './Icono';
import { moverFoco, ordenarCosmeticos, propsOpcion, type Marcado } from './SelectorEscudo';

type Tipo = 'dorso' | 'marco' | 'cesped';
const ORIGINAL: Record<Tipo, string> = { dorso: 'dorso-original', marco: 'marco-original', cesped: 'cesped-original' };
const ANCLA: Record<Tipo, string> = { dorso: 'dorsos', marco: 'marcos', cesped: 'cesped' };

interface Props {
  /** null = el de por defecto. */
  elegido: string | null;
  onElegir: (id: string | null) => void;
  desactivado?: boolean;
  /** Carrusel encendido (spec 019, ronda 3). */
  carrusel?: Marcado;
}

function Muestra({ c, tipo }: { c: Cosmetico; tipo: Tipo }) {
  const d = (c.datos ?? {}) as { imagen?: string };
  if (tipo === 'cesped') return <span className="miniatura-cesped campo" style={estiloDatosCesped(c.datos)} />;
  return d.imagen ? <img src={d.imagen} alt="" width={48} height={72} loading="lazy" className={`miniatura-${tipo}`} /> : <span className={`miniatura-${tipo} por-defecto`} />;
}

function Selector({ tipo, elegido, onElegir, desactivado = false, etiqueta, carrusel }: Props & { tipo: Tipo; etiqueta: string }) {
  const { catalogo, error } = useCatalogoCosmeticos();
  if (error && !catalogo) return <p className="nota">No se han podido cargar los cosméticos.</p>;
  if (!catalogo) return <p className="nota">Cargando…</p>;
  const actual = elegido ?? ORIGINAL[tipo];
  const { disponibles, bloqueados } = ordenarCosmeticos(
    catalogo.cosmeticos.filter((c) => c.tipo === tipo),
    carrusel ? null : actual,
    false,
  );
  return (
    <div className={`selector-cosmeticos selector-${tipo}`} role="group" aria-label={etiqueta} onKeyDown={moverFoco}>
      <ul className="rejilla-cosmeticos">
        {disponibles.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className="opcion-cosmetico"
              data-cosmetico={c.id}
              {...propsOpcion(c.id, c.id === actual, carrusel, () => onElegir(c.id === ORIGINAL[tipo] ? null : c.id))}
              aria-label={c.nombre}
              title={c.nombre}
              data-ayuda={c.nombre}
              disabled={desactivado}
            >
              <Muestra c={c} tipo={tipo} />
            </button>
          </li>
        ))}
        {bloqueados.map((c) => (
          <li key={c.id} className="cosmetico-bloqueado">
            <span className="opcion-cosmetico" data-cosmetico={c.id} data-ayuda={`${c.nombre}: bloqueado`} title={`${c.nombre}: bloqueado`}>
              <Muestra c={c} tipo={tipo} />
              <Icono nombre="candado" etiqueta="Bloqueado" className="candado" />
            </span>
          </li>
        ))}
      </ul>
      {bloqueados.length > 0 && (
        <Link className="enlace-tienda" to={`/tienda#${ANCLA[tipo]}`}>
          Ver en la tienda
        </Link>
      )}
    </div>
  );
}

export const SelectorDorso = (p: Props) => <Selector {...p} tipo="dorso" etiqueta="Dorso de las cartas" />;
export const SelectorMarco = (p: Props) => <Selector {...p} tipo="marco" etiqueta="Marco de las cartas" />;
export const SelectorCesped = (p: Props) => <Selector {...p} tipo="cesped" etiqueta="Césped" />;
