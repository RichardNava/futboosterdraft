import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAmbiente } from '../sonido/ambiente';
import { chapasDelPartido, equipoMarcador } from '../componentes/chapa';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ErrorApi, marcarVisto, obtenerReproduccion } from '../api/cliente';
import { enCache } from '../api/cache';
import { jugadoresDe, Lienzo2D, type Superposicion } from '../campo2d/Lienzo2D';
import { RelojReproduccion, VELOCIDADES, type EstadoReloj, type Velocidad } from '../campo2d/relojReproduccion';
import { datosVacios, incorporarTramo, type TramoRecibido } from '../campo2d/tramos';
import { BarraPrincipal } from '../componentes/BarraPrincipal';
import { Aviso } from '../componentes/Aviso';
import { Estadisticas } from '../componentes/Estadisticas';
import { EquiposFranja, GoleadoresFranja, Marcador as MarcadorPartido } from '../componentes/Marcador';
import { ResultadoPartido } from '../componentes/ResultadoPartido';
import { goleadoresDe } from '../componentes/goleadores';
import { ResumenEventos, type EventoVista } from '../componentes/ResumenEventos';
import { ETIQUETA_FASE, type Inicio, type Marcador } from './PartidoRapido';
import { PantallaCargando } from '../componentes/Esqueleto';
import { PantallaError } from '../componentes/Aviso';

interface TramoReproduccion extends TramoRecibido {
  minuto: string;
  eventos: (TramoRecibido['eventos'][number] & EventoVista)[];
  marcador: Marcador;
}

interface Reproduccion {
  inicio: Inicio;
  tramos: TramoReproduccion[];
  fin: { marcador: Marcador; estadisticas: unknown; eventos: EventoVista[] };
}

const PAUSAS = new Set(['descanso', 'pre_prorroga']);
const AVISO: Partial<Record<EstadoReloj, string>> = {
  gol: '¡Gol!',
  descanso: 'Descanso',
  pre_prorroga: 'Final del tiempo reglamentario: habrá prórroga',
  fin: 'Final del partido',
};

/** Índice del último tramo antes de la siguiente pausa (descanso, antes de la prórroga) o del final. */
function hastaLaPausa(tramos: TramoReproduccion[], desde: number): number {
  for (let i = desde; i < tramos.length; i++) if (PAUSAS.has(tramos[i]!.fase)) return i;
  return tramos.length - 1;
}

/** Aviso de un partido jugado con un motor que ya no puede volver a simularlo (research R2). */
const AVISO_VERSION_ANTERIOR = 'Este partido se jugó con una versión anterior del motor';

interface ResumenGuardado {
  alineaciones?: Inicio['alineaciones'] | null;
  dorsales?: Inicio['dorsales'];
  local: { nombre: string };
  visitante: { nombre: string };
  marcador: Marcador;
  eventos: EventoVista[];
  estadisticas: unknown;
}

const movimientoReducido = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/**
 * Reproducción de un partido entre humanos ya resuelto (spec 002, FR-030; research R8): cada humano lo ve
 * cuando quiere, con su propia velocidad (x2, x4 o x8) y sin panel de cambios. Se detiene en el descanso y
 * antes de la prórroga hasta pulsar «Continuar», y «Finalizar partido» salta al final. Al llegar al final
 * se marca como visto y el resultado pasa a contar en su clasificación.
 */
export function ReproduccionPartido() {
  const { partidaId, partidoId } = useParams();
  const navegar = useNavigate();
  const [datos, setDatos] = useState<Reproduccion | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Partido 2.x: no se puede reproducir, solo se muestra su resumen guardado.
  const [resumen, setResumen] = useState<ResumenGuardado | null>(null);
  // Rápida: último tramo que se ve (se amplía con «Continuar»).
  const [hasta, setHasta] = useState(0);
  const [alFinal, setAlFinal] = useState(false);
  const [tick, setTick] = useState(0);
  const [estadoReloj, setEstadoReloj] = useState<EstadoReloj>('cargando');
  const [reloj] = useState(() => new RelojReproduccion());
  const [velocidad, setVelocidad] = useState<Velocidad>(reloj.velocidad);
  const reproduccion = useRef(datosVacios());
  const visto = useRef(false);
  const sinRotulos = useMemo(movimientoReducido, []);

  // Con lo que dejó el loader en la caché se pinta antes del primer fotograma, sin esqueleto (spec 014, FR-025).
  useLayoutEffect(() => {
    let vigente = true;
    const cargado = (r: Reproduccion) => {
      if (!vigente) return;
      reproduccion.current = datosVacios();
      for (const t of r.tramos) incorporarTramo(reproduccion.current, reloj, t);
      setDatos(r);
      setHasta(hastaLaPausa(r.tramos, 0));
    };
    const enMemoria = enCache<Reproduccion>(`/api/partidos/${partidoId}/reproduccion`);
    if (enMemoria) {
      cargado(enMemoria);
      return;
    }
    obtenerReproduccion<Reproduccion>(partidoId!)
      .then(cargado)
      .catch((e: unknown) => {
        if (!vigente) return;
        // Un cruce de Duelos o Ruleta no tiene reproducción: se ve en su pantalla (spec 019, ronda 5).
        if (e instanceof ErrorApi && e.codigo === 'NO_APLICA') {
          navegar(`/partidas/${partidaId}/duelos/${partidoId}`, { replace: true });
          return;
        }
        if (e instanceof ErrorApi && e.codigo === 'VERSION_NO_REPRODUCIBLE') {
          api<ResumenGuardado>(`/api/partidos/${partidoId}`)
            .then((r) => vigente && setResumen(r))
            .catch(() => vigente && setError(AVISO_VERSION_ANTERIOR));
          void marcarVisto(partidoId!).catch(() => undefined);
          return;
        }
        setError(e instanceof ErrorApi ? e.message : 'No se pudo cargar el partido');
      });
    return () => {
      vigente = false;
    };
  }, [partidoId, reloj, navegar, partidaId]);

  const es2d = datos?.inicio.modalidad === '2d';
  const ultimoTramo = datos ? datos.tramos.length - 1 : 0;
  const tramoLimite = datos?.tramos[hasta];
  // En la rápida no hay reloj: se ve cada tramo entero.
  const tickVisible = es2d ? tick : (tramoLimite?.hastaTick ?? 0);
  const llegoAlLimite = es2d ? estadoReloj === 'descanso' || estadoReloj === 'pre_prorroga' : datos !== null && tramoLimite !== undefined;
  const terminado = alFinal || (es2d ? estadoReloj === 'fin' : datos !== null && hasta === ultimoTramo);

  // Público de fondo en la 2D (spec 012, ronda 3), como en directo.
  useAmbiente(!es2d || terminado ? 0 : estadoReloj === 'reproduciendo' || estadoReloj === 'gol' ? 1 : 0.35);

  // Al terminar de verlo (o al finalizar), el resultado deja de estar pendiente de ver.
  useEffect(() => {
    if (!terminado || visto.current || !partidoId) return;
    visto.current = true;
    void marcarVisto(partidoId).catch(() => {
      visto.current = false;
    });
  }, [terminado, partidoId]);

  const jugadores = useMemo(() => (datos ? jugadoresDe(datos.inicio) : new Map()), [datos]);
  const eventosVistos = useMemo(
    () =>
      (datos?.tramos ?? [])
        .slice(0, es2d ? undefined : hasta + 1)
        .flatMap((t) => t.eventos)
        .filter((e) => terminado || e.tick <= tickVisible),
    [datos, hasta, tickVisible, terminado, es2d],
  );
  const goles = (lado: 'local' | 'visitante') => eventosVistos.filter((e) => e.tipo === 'gol' && e.equipo === lado).length;
  const marcador: Marcador = terminado && datos ? datos.fin.marcador : { local: goles('local'), visitante: goles('visitante') };
  const tramoActual = datos?.tramos.find((t) => t.hastaTick >= tickVisible) ?? tramoLimite;
  const fase = terminado ? 'finalizado' : (tramoActual?.fase ?? 'primera_parte');
  const minuto = tramoActual?.minuto ?? "1'";
  const aviso = terminado ? 'Final del partido' : es2d ? (AVISO[estadoReloj] ?? null) : null;

  const superposicion = useRef<Superposicion>({ marcador, minuto, aviso });
  superposicion.current = { marcador, minuto, aviso };

  const alAvanzar = useCallback(
    (t: number) => {
      setTick(t);
      setEstadoReloj(reloj.estado);
    },
    [reloj],
  );

  if (error) return <PantallaError mensaje={error} />;
  if (resumen) {
    const nombres = { local: resumen.local.nombre, visitante: resumen.visitante.nombre };
    const porId = resumen.alineaciones ? jugadoresDe({ alineaciones: resumen.alineaciones, dorsales: resumen.dorsales ?? {} } as Inicio) : new Map();
    const nombreJugador = (id: number) => porId.get(id)?.nombre ?? String(id);
    return (
      <main className="pantalla partido reproduccion">
        <h1 className="solo-lectores">
          {resumen.local.nombre} {resumen.marcador.local} – {resumen.marcador.visitante} {resumen.visitante.nombre}
        </h1>
        <MarcadorPartido local={{ nombre: resumen.local.nombre }} visitante={{ nombre: resumen.visitante.nombre }} marcador={resumen.marcador} fase="Final" goleadores={goleadoresDe(resumen.eventos, nombreJugador)} />
        <Aviso tipo="informacion">
          <p>{AVISO_VERSION_ANTERIOR}: solo está disponible su resumen.</p>
        </Aviso>
        <div className="resultado-cuerpo">
          <section aria-label="Eventos del partido">
            <h2>Resumen del partido</h2>
            <ResumenEventos eventos={resumen.eventos} nombre={nombreJugador} nombresEquipo={nombres} />
          </section>
          {resumen.estadisticas !== null && resumen.estadisticas !== undefined && (
            <section aria-label="Estadísticas">
              <h2>Estadísticas</h2>
              <Estadisticas datos={resumen.estadisticas as never} nombres={nombres} />
            </section>
          )}
        </div>
        <div className="barra-principal">
          <div className="barra-principal-botones">
            <Link className="boton boton-principal" data-principal="" to={`/partidas/${partidaId}/torneo`}>
              Siguiente
            </Link>
          </div>
        </div>
      </main>
    );
  }
  if (!datos) return <PantallaCargando forma="campo" texto="Cargando el partido…" />;

  const { inicio } = datos;
  const nombresEquipo = { local: inicio.local.nombre, visitante: inicio.visitante.nombre };
  const nombre = (id: number) => {
    const j = jugadores.get(id);
    return j ? `${j.dorsal ? `${j.dorsal}. ` : ''}${j.nombre}` : String(id);
  };

  const continuar = () => {
    if (es2d) {
      reloj.continuar();
      setEstadoReloj(reloj.estado);
    } else setHasta(hastaLaPausa(datos.tramos, hasta + 1));
  };
  const finalizar = () => {
    setHasta(ultimoTramo);
    setAlFinal(true);
    reloj.situar(reloj.limite);
  };
  const elegirVelocidad = (v: Velocidad) => {
    reloj.velocidad = v;
    setVelocidad(v);
  };
  const puedeContinuar = es2d ? llegoAlLimite : hasta < ultimoTramo;

  // Al terminar (o al finalizar), la misma pantalla de resultado que en directo (spec 003, FR-026).
  if (terminado) {
    return (
      <ResultadoPartido
        partidaId={partidaId!}
        local={equipoMarcador(inicio, 'local')}
        visitante={equipoMarcador(inicio, 'visitante')}
        marcador={datos.fin.marcador}
        eventos={datos.fin.eventos}
        estadisticas={datos.fin.estadisticas}
        nombre={nombre}
      />
    );
  }

  const nota = <p className="nota">{ETIQUETA_FASE[fase] ?? fase}. Partido ya jugado: lo ves a tu ritmo, sin cambios.</p>;
  const seccionEventos = (
    <section aria-label="Eventos del partido">
      <h2>Lo que ha pasado</h2>
      <ResumenEventos eventos={eventosVistos} nombre={nombre} nombresEquipo={nombresEquipo}
        chapas={chapasDelPartido(inicio.equipaciones, inicio.escudos)}
      />
    </section>
  );

  return (
    <main className={es2d ? 'pantalla partido reproduccion partido-2d' : 'pantalla partido reproduccion'}>
      <h1 className={es2d ? 'solo-lectores' : ''}>
        {inicio.local.nombre} {marcador.local} – {marcador.visitante} {inicio.visitante.nombre}
      </h1>
      {es2d ? (
        <>
          <div className="franja-2d">
            <p className="marcador-2d" aria-live="polite">
              <EquiposFranja local={equipoMarcador(inicio, 'local')} visitante={equipoMarcador(inicio, 'visitante')} goles={marcador} />
              <span className="nota">{minuto}</span>
            </p>
            <div className="velocidades segmentado" role="group" aria-label="Velocidad de reproducción">
              {VELOCIDADES.map((v) => (
                <button key={v} type="button" aria-pressed={v === velocidad} onClick={() => elegirVelocidad(v)}>
                  x{v}
                </button>
              ))}
            </div>
            {/* Goleadores con su minuto, solo los goles ya vistos (ronda 4, FR-053). */}
            <GoleadoresFranja
              local={equipoMarcador(inicio, 'local')}
              visitante={equipoMarcador(inicio, 'visitante')}
              goleadores={goleadoresDe(eventosVistos, nombre)}
            />
          </div>
          {/* Campo y carril lateral a la medida de la ventana (FR-049). */}
          <div className="partido-2d-mesa">
            <div className="partido-2d-zona">
              <Lienzo2D
                inicio={inicio}
                reloj={reloj}
                datos={reproduccion}
                superposicion={superposicion}
                alAvanzar={alAvanzar}
                sinRotulos={sinRotulos}
                etiqueta={`${inicio.local.nombre} ${marcador.local}, ${inicio.visitante.nombre} ${marcador.visitante}. Minuto ${minuto}.`}
              />
            </div>
            <div className="partido-2d-lateral">
              {nota}
              {seccionEventos}
            </div>
          </div>
        </>
      ) : (
        <>
          {nota}
          {seccionEventos}
        </>
      )}

      <BarraPrincipal
        principal={puedeContinuar ? { etiqueta: 'Continuar', onClick: continuar } : { etiqueta: 'Finalizar partido', onClick: finalizar }}
        secundarios={puedeContinuar ? [{ etiqueta: 'Finalizar partido', onClick: finalizar }] : []}
      />
    </main>
  );
}
