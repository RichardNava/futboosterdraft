import { BarraPrincipal } from '../componentes/BarraPrincipal';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { api, ErrorApi } from '../api/cliente';
import { useConexion, useCuentaAtras } from '../conexion/useConexion';
import { useSesion } from '../estado/sesion';
import { CampoNombreEquipo } from '../componentes/CampoNombreEquipo';
import { EstadoVacio } from '../componentes/EstadoVacio';
import { Insignia } from '../componentes/Insignia';
import { NombreRecortado } from '../componentes/NombreRecortado';
import { mostrarAviso } from '../estado/avisos';
import { DESCRIPCION_DIFICULTAD, ETIQUETA_DIFICULTAD, ETIQUETA_NIVEL_NPC, ETIQUETA_RAREZA, etiquetaNPC, type Dificultad, type NivelNPC, type NivelRareza } from '../textos/niveles';
import { PantallaCargando } from '../componentes/Esqueleto';
import { Aviso } from '../componentes/Aviso';
import { SobreDecorativo } from '../componentes/SobreDecorativo';
import { ConfigDuelos } from '../componentes/ConfigDuelos';
import type { ConfigDuelos as Duelos } from '@fbd/domain';
import { Dialogo } from '../componentes/Dialogo';
import { DialogoApuesta } from '../componentes/DialogoApuesta';
import { Fragmentos } from '../componentes/Fragmentos';
import { textoPlazo } from '../textos/torneos';

interface ParticipanteSala {
  id: string;
  nombre: string;
  tipo: 'humano' | 'npc';
  nivelNPC: string | null;
  conectado: boolean;
  esAnfitrion: boolean;
  nombreAjustado?: boolean;
  /** Spec 019: el anfitrión puede expulsarlo. */
  expulsable?: boolean;
}

interface Sala {
  participantes: ParticipanteSala[];
  plazasLibres: number;
  venceBusquedaEn: string | null;
  modo?: string;
  /** Modo Duelo de jugadores (spec 005): formación común y Estado de forma. */
  duelos?: Duelos | null;
  /** Spec 019: sala pública, modalidad, plazo, apuesta y bote, Ruleta y caducidad. */
  publica?: boolean;
  modalidad?: 'compartida' | 'independiente';
  plazoJornadaMin?: number;
  apuesta?: number;
  bote?: number;
  ruleta?: { tipo: 'comun' | 'individual'; formacion: string; estadoForma: boolean } | null;
  caducaEn?: string | null;
}

/** Sala de espera (T053): participantes, búsqueda y acciones del anfitrión. */
export function Sala() {
  const { partidaId } = useParams();
  const navegar = useNavigate();
  const usuario = useSesion((s) => s.usuario);
  const [sala, setSala] = useState<Sala | null>(null);
  const [anfitrionId, setAnfitrionId] = useState<string | null>(null);
  const [nivel, setNivel] = useState('intermedio');
  const [error, setError] = useState<string | null>(null);
  /** null = aún no se sabe; false = el usuario no participa y puede unirse. */
  const [participa, setParticipa] = useState<boolean | null>(null);
  const [yo, setYo] = useState<string | null>(null);
  const [dificultad, setDificultad] = useState<Dificultad | null>(null);
  const [nivelRareza, setNivelRareza] = useState<NivelRareza | null>(null);
  // Spec 019: apuesta de la partida (para unirse por enlace), confirmación de expulsar y diálogo de la apuesta.
  const [apuestaPartida, setApuestaPartida] = useState(0);
  const [expulsando, setExpulsando] = useState<ParticipanteSala | null>(null);
  const [aceptandoApuesta, setAceptandoApuesta] = useState(false);

  useEffect(() => {
    api<{ miParticipanteId: string | null; dificultad?: Dificultad; nivelRareza?: NivelRareza; apuesta?: number; modo?: string }>(`/api/partidas/${partidaId}`)
      .then((p) => {
        setParticipa(p.miParticipanteId !== null);
        setYo(p.miParticipanteId);
        setDificultad(p.dificultad ?? null);
        // Spec 019 (FR-074): en la Ruleta, la rareza no se aplica.
        setNivelRareza(p.modo === 'ruleta' ? null : (p.nivelRareza ?? null));
        setApuestaPartida(p.apuesta ?? 0);
      })
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : 'No se pudo cargar la partida'));
  }, [partidaId]);

  const { conexion, estado, conectada } = useConexion(participa ? partidaId : undefined, (m) => {
    if (m.t === 'sala.actualizada') setSala(m as unknown as Sala);
    // Spec 019 (R3): el anfitrión te ha expulsado.
    if (m.t === 'sala.expulsado') {
      mostrarAviso('advertencia', 'El anfitrión te ha expulsado de la sala');
      navegar('/buscar-torneos', { replace: true });
    }
  });

  useEffect(() => {
    if (!estado) return;
    if (estado.fase === 'sala') {
      setSala(estado.vista.sala);
      setAnfitrionId(estado.vista.partida.anfitrionId);
    } else if (estado.fase === 'draft') navegar(`/partidas/${partidaId}/draft`, { replace: true });
    else if (estado.fase === 'ruleta') navegar(`/partidas/${partidaId}/ruleta`, { replace: true });
    else navegar(`/partidas/${partidaId}/plantillas`, { replace: true });
  }, [estado, navegar, partidaId]);

  // Una sala pública no tiene búsqueda: caduca a los 60 min (spec 019, FR-005).
  const restante = useCuentaAtras(sala?.publica ? sala.caducaEn : sala?.venceBusquedaEn, conexion);
  // Sin más humanos en la sala (spec 004, contracts/ui.md §7).
  const soloYo = sala !== null && sala.participantes.filter((p) => p.tipo === 'humano').length <= 1;
  const esAnfitrion = usuario?.id === anfitrionId;

  const accion = async (ruta: string, cuerpo?: unknown) => {
    setError(null);
    try {
      await api(`/api/partidas/${partidaId}/${ruta}`, { metodo: 'POST', cuerpo, idempotente: true });
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No se pudo completar la acción');
    }
  };

  const copiarEnlace = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/partidas/${partidaId}/sala`);
      mostrarAviso('exito', 'Enlace copiado');
    } catch {
      mostrarAviso('error', 'No se ha podido copiar el enlace. Cópialo desde la barra de direcciones.');
    }
  };

  const salirDeSala = async () => {
    setError(null);
    try {
      await api(`/api/partidas/${partidaId}/salir`, { metodo: 'POST' });
      navegar(esAnfitrion ? '/' : '/buscar-torneos', { replace: true });
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No se ha podido salir de la sala');
    }
  };

  const unirse = async (aceptada = false) => {
    setError(null);
    // Spec 019 (FR-037): con apuesta, primero se acepta.
    if (apuestaPartida > 0 && !aceptada) {
      setAceptandoApuesta(true);
      return;
    }
    setAceptandoApuesta(false);
    try {
      const r = await api<{ miParticipanteId: string | null }>(`/api/partidas/${partidaId}/unirse`, {
        metodo: 'POST',
        idempotente: true,
        ...(apuestaPartida > 0 ? { cuerpo: { apuestaAceptada: apuestaPartida } } : {}),
      });
      setYo(r.miParticipanteId);
      setParticipa(true);
      mostrarAviso('exito', 'Te has unido a la partida');
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No te has podido unir a la partida. Vuelve a intentarlo.');
    }
  };

  if (participa === false) {
    return (
      <main className="pantalla">
        <h1>Unirse a la partida</h1>
        {usuario?.tipo === 'invitado' ? (
          <p>Necesitas una cuenta registrada para jugar con otras personas.</p>
        ) : (
          <BarraPrincipal principal={{ etiqueta: 'Unirme', onClick: () => unirse() }} />
        )}
        {aceptandoApuesta && <DialogoApuesta apuesta={apuestaPartida} alAceptar={() => void unirse(true)} alCancelar={() => setAceptandoApuesta(false)} />}
        {error && (
          <Aviso tipo="error">
            <p>{error}</p>
          </Aviso>
        )}
      </main>
    );
  }

  if (!sala) {
    if (error)
      return (
        <main className="pantalla">
          <Aviso tipo="error">
            <p>{error}</p>
          </Aviso>
        </main>
      );
    return <PantallaCargando forma="filas" texto={conectada ? 'Cargando la sala…' : 'Conectando…'} />;
  }

  return (
    <main className="pantalla sala">
      <header className="cabecera-pantalla sala-cabecera">
        <div>
          <h1>Sala</h1>
          {dificultad && (
            <p className="nota" data-testid="dificultad">
              Dificultad: <strong>{ETIQUETA_DIFICULTAD[dificultad]}</strong>. {DESCRIPCION_DIFICULTAD[dificultad]}
            </p>
          )}
          {/* Spec 013 (FR-016): el nivel de rareza, igual para todos los de la partida. */}
          {nivelRareza ? (
            <p className="nota" data-testid="rareza">
              Rareza: <strong>{ETIQUETA_RAREZA[nivelRareza]}</strong>
            </p>
          ) : (
            sala.modo === 'ruleta' && <p className="nota">Rareza: <strong>No aplica</strong></p>
          )}
          {/* Spec 019: pública, modalidad, plazo, apuesta y bote, tipo de ruleta. */}
          <p className="nota sala-etiquetas" data-testid="modalidad">
            {sala.publica && <Insignia texto="Pública" />} {sala.modalidad === 'independiente' ? 'Independiente: cada uno juega su copia del torneo' : `Compartida · ${textoPlazo(sala.plazoJornadaMin ?? 60)} por jornada`}
            {sala.ruleta && <> · Ruleta {sala.ruleta.tipo === 'comun' ? 'común' : 'individual'}</>}
            {(sala.apuesta ?? 0) > 0 && (
              <>
                {' '}
                · Apuesta <Fragmentos cantidad={sala.apuesta!} /> · Bote <Fragmentos cantidad={sala.bote ?? 0} />
              </>
            )}
          </p>
        </div>
        {restante !== null && (
          <p className="sala-cuenta" aria-live="off">
            <span className="sala-cuenta-etiqueta">{sala.publica ? 'La sala caduca en' : 'El draft empezará en'}</span>
            <strong className="cifra-cartel">
              {Math.floor(restante / 60)}:{String(restante % 60).padStart(2, '0')}
            </strong>
            {sala.plazasLibres > 0 && <span className="nota">{sala.plazasLibres} plazas libres se rellenarán con NPC</span>}
          </p>
        )}
      </header>

      <div className="sala-rejilla">
        <section className="sala-mesa" aria-labelledby="titulo-mesa-sala">
          <h2 id="titulo-mesa-sala">Mesa del draft</h2>
          {soloYo && (
            <EstadoVacio
              mensaje="Solo estás tú. Puedes empezar contra la IA o esperar a que alguien se una con el enlace."
              accion={
                usuario?.tipo === 'registrado' && (
                  <button type="button" className="secundario" onClick={() => void copiarEnlace()}>
                    Copiar enlace
                  </button>
                )
              }
            />
          )}
          <ul className="lista-participantes" aria-label="Participantes">
            {sala.participantes.map((p, i) => (
              <li key={p.id} className={p.id === yo ? 'propio' : undefined}>
                <span className="asiento" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="iniciales" aria-hidden="true">
                  {iniciales(p.nombre)}
                </span>
                <span className="participante-datos">
                  <NombreRecortado texto={p.nombre} como="strong" />
                  <span className="participante-insignias">
                    <span className={`punto ${p.conectado ? 'conectado' : ''}`} role="img" aria-label={p.conectado ? 'Conectado' : 'Desconectado'} />
                    {p.esAnfitrion && <Insignia texto="Anfitrión" suave />}
                    {p.tipo === 'npc' && <span className={`etiqueta nivel-npc ${p.nivelNPC ?? ''}`}>{etiquetaNPC(p.nivelNPC)}</span>}
                  </span>
                </span>
                {esAnfitrion && p.expulsable && (
                  <button type="button" className="secundario participante-expulsar" onClick={() => setExpulsando(p)}>
                    Expulsar
                  </button>
                )}
              </li>
            ))}
            {Array.from({ length: sala.plazasLibres }, (_, i) => (
              <li key={`libre-${i}`} className="libre">
                <span className="asiento" aria-hidden="true">
                  {sala.participantes.length + i + 1}
                </span>
                Plaza libre
              </li>
            ))}
          </ul>
          {esAnfitrion && sala.plazasLibres > 0 && (
            <div className="acciones">
              <select aria-label="Nivel del NPC" value={nivel} onChange={(e) => setNivel(e.target.value)}>
                {(Object.keys(ETIQUETA_NIVEL_NPC) as NivelNPC[]).map((n) => (
                  <option key={n} value={n}>
                    {ETIQUETA_NIVEL_NPC[n]}
                  </option>
                ))}
              </select>
              <button type="button" className="secundario" onClick={() => void accion('npc', { nivel })}>
                Añadir NPC
              </button>
            </div>
          )}
          {usuario?.tipo === 'registrado' && !soloYo && (
            <p>
              <button type="button" className="secundario" onClick={() => void copiarEnlace()}>
                Copiar enlace
              </button>
            </p>
          )}
        </section>

        {(sala.modo === 'duelos' || sala.modo === 'ruleta') && sala.duelos && <ConfigDuelos partidaId={partidaId!} duelos={sala.duelos} editable={esAnfitrion} />}
        <div className="sala-lateral panel">
          {(() => {
            const mio = sala.participantes.find((p) => p.id === yo);
            if (!mio) return null;
            return (
              <CampoNombreEquipo
                partidaId={partidaId!}
                actual={mio.nombre}
                otros={sala.participantes.filter((p) => p.id !== yo).map((p) => p.nombre)}
                ajustado={mio.nombreAjustado}
              />
            );
          })()}
          <SobreDecorativo className="sala-sobre" />
          <p className="nota">
            {sala.modo === 'ruleta'
              ? 'Once tiradas a la vez: en cada una sale una condición y eliges una de 4 cartas para un hueco de tu once.'
              : 'Cada participante abre un sobre de 8 cartas por ronda, se queda una y pasa el resto. Tres rondas: 24 jugadores.'}
          </p>
        </div>
      </div>
      {error && (
        <Aviso tipo="error">
          <p>{error}</p>
        </Aviso>
      )}
      {expulsando && (
        <Dialogo etiqueta="Expulsar de la sala" alEscape={() => setExpulsando(null)} alPulsarFondo={() => setExpulsando(null)}>
          <h2>¿Expulsar a {expulsando.nombre}?</h2>
          <p>No podrá volver a unirse a este torneo. Si apostó, se le devuelve la apuesta.</p>
          <div className="acciones">
            <button
              type="button"
              onClick={() => {
                const id = expulsando.id;
                setExpulsando(null);
                void accion('expulsar', { participanteId: id });
              }}
            >
              Expulsar
            </button>
            <button type="button" className="secundario" onClick={() => setExpulsando(null)}>
              Cancelar
            </button>
          </div>
        </Dialogo>
      )}
      <BarraPrincipal
        principal={esAnfitrion ? { etiqueta: 'Empezar', onClick: () => accion('iniciar') } : null}
        secundarios={[{ etiqueta: esAnfitrion ? 'Cancelar torneo' : 'Salir de la sala', onClick: salirDeSala }]}
        estado={esAnfitrion ? 'Empieza el draft cuando quieras; las plazas libres se rellenan con NPC.' : 'Esperando a que el anfitrión empiece el draft…'}
      />
    </main>
  );
}

/** Iniciales de un nombre de equipo para su distintivo («Sporting Faro» → «SF»). */
function iniciales(nombre: string): string {
  const palabras = nombre.split(/\s+/).filter((p) => p.length > 0 && !/^(de|del|la|el|los|las)$/i.test(p));
  return (palabras.length > 1 ? palabras[0]![0]! + palabras[1]![0]! : (palabras[0] ?? '?').slice(0, 2)).toLocaleUpperCase('es');
}
