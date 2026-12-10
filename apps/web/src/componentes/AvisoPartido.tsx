import { esModoDuelos } from '@fbd/domain';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { abrirPartido } from '../api/cliente';
import { useConexion, useCuentaAtras } from '../conexion/useConexion';
import { usePartidaActiva } from '../estado/partidaActiva';
import type { AccionBarra } from './BarraPrincipal';
import { SelectorModo, type Modalidad } from './SelectorModo';

interface Preparacion {
  jornada: number | null;
  partidoId: string | null;
  rival: { id: string; nombre: string; humano?: boolean } | null;
  venceEn: string | null;
  /** Última modalidad usada por el participante (spec 003, FR-032). */
  modalidadPreferida?: Modalidad;
  /** Modo de la partida: en Duelos y Ruleta no hay simulación que elegir (spec 019, ronda 5). */
  modo?: string;
}

interface EstadoPreparacion {
  prep: Preparacion & { partidoId: string; rival: NonNullable<Preparacion['rival']> };
  contraHumano: boolean;
  /** Cruce de Duelos o Ruleta: se confirma el once y se ven los duelos, sin instantánea ni 2D. */
  duelos: boolean;
  modalidad: Modalidad;
  setModalidad: (m: Modalidad) => void;
  /** Segundos que quedan del plazo de la jornada, si lo hay. */
  restante: number | null;
  /** Acción principal: «Comenzar partido» o «Ver partido». */
  accion: AccionBarra;
}

/**
 * Preparación del próximo partido (spec 002 y 003): rival, plazo, modalidad elegida y la acción de abrirlo. Cuando
 * empieza el partido, lleva a su pantalla. Devuelve `null` si no hay ningún partido por jugar.
 */
export function usePreparacionPartido(partidaId: string): EstadoPreparacion | null {
  const navegar = useNavigate();
  const [anunciada, setAnunciada] = useState<Preparacion | null>(null);
  const [elegida, setElegida] = useState<Modalidad | null>(null);
  const { conexion, estado } = useConexion(partidaId, (m) => {
    if (m.t === 'partido.inicio') navegar(`/partidas/${partidaId}/partido/${String(m.partidoId)}`);
    else if (m.t === 'preparacion.inicio') {
      const jornada = (m.jornada as number | undefined) ?? null;
      setAnunciada({
        jornada,
        partidoId: m.partidoId as string,
        rival: m.rival as Preparacion['rival'],
        venceEn: (m.venceEn as string | undefined) ?? null,
        ...(m.modalidadPreferida ? { modalidadPreferida: m.modalidadPreferida as Modalidad } : {}),
        ...(typeof m.modo === 'string' ? { modo: m.modo } : {}),
      });
      setElegida(null);
    }
  });

  // Si al conectar ya hay un partido en juego (no terminado), se va directamente a él.
  useEffect(() => {
    const p = estado?.vista?.partido;
    if (p && p.fase !== 'finalizado') navegar(`/partidas/${partidaId}/partido/${p.inicio.partidoId}`);
  }, [estado, navegar, partidaId]);

  const prep: Preparacion | null = anunciada ?? (estado?.fase === 'torneo' ? estado.vista.preparacion : null);
  const restante = useCuentaAtras(prep?.venceEn ?? null, conexion);
  if (!prep?.rival || !prep.partidoId) return null;

  const contraHumano = prep.rival.humano === true;
  const partidoId = prep.partidoId;
  const duelos = !!prep.modo && esModoDuelos(prep.modo);
  const modalidad = elegida ?? prep.modalidadPreferida ?? 'rapida';
  const abrir = async () => {
    // Un cruce de duelos no tiene reproducción: el torneo lleva a confirmar el once o a ver los duelos.
    if (duelos) return navegar(`/partidas/${partidaId}/torneo`);
    const { modo, modalidad: abierta } = await abrirPartido(partidoId, modalidad);
    // La pantalla del partido se monta ya con su modalidad: sin esqueleto propio ni salto del Marco (spec 016, ronda 3).
    if (modo === 'directo') usePartidaActiva.getState().actualizar({ modalidadPartido: abierta });
    navegar(
      modo === 'directo'
        ? `/partidas/${partidaId}/partido/${partidoId}`
        : `/partidas/${partidaId}/reproduccion/${partidoId}`,
    );
  };
  return {
    prep: prep as EstadoPreparacion['prep'],
    contraHumano,
    duelos,
    modalidad,
    setModalidad: setElegida,
    restante,
    accion: {
      etiqueta: duelos ? 'Ir al torneo' : contraHumano ? 'Ver partido' : 'Comenzar partido',
      onClick: abrir,
    },
  };
}

/** Cartel del próximo partido (spec 004, FR-045): rival en cartel, plazo y selector de modo (el botón va en la barra principal). */
/** `compacta` (spec 019, ronda 7): una franja con jornada, rival y plazo, y el selector de modo reducido (Plantillas). */
export function TarjetaPreparacion({ preparacion, compacta = false }: { preparacion: EstadoPreparacion; compacta?: boolean }) {
  const { prep, contraHumano, duelos, restante, modalidad, setModalidad } = preparacion;
  const horas = Math.floor((restante ?? 0) / 3600);
  const minutos = Math.floor(((restante ?? 0) % 3600) / 60);
  return (
    <section
      className={compacta ? 'partido-cartel tarjeta-preparacion compacta' : 'partido-cartel tarjeta-preparacion'}
      role="status"
      aria-label="Próximo partido"
    >
      <div className="partido-cartel-info">
        <p className="partido-cartel-jornada">
          {prep.jornada !== null ? `Jornada ${prep.jornada}: próximo partido` : 'Próximo partido'}
        </p>{' '}
        <h2 className="partido-cartel-rival">
          <span className="partido-cartel-contra">contra</span> {prep.rival.nombre}
        </h2>
        <p className="nota">
          {prep.venceEn && restante !== null && `Tienes ${horas} h ${minutos} min para jugarlo. `}
          {compacta
            ? null
            : duelos
            ? 'Cada jugador de tu once se enfrenta al rival de su misma casilla. Desde el torneo confirmas el once y ves los duelos.'
            : contraHumano
              ? 'Se jugará con la alineación que tengas guardada al abrirlo.'
              : 'Confirma tu alineación antes de empezar.'}
        </p>
      </div>
      {!duelos && <SelectorModo valor={modalidad} onCambiar={setModalidad} />}
    </section>
  );
}
