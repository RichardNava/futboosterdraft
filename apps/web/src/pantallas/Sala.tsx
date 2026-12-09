import { BarraPrincipal } from '../componentes/BarraPrincipal';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ErrorApi } from '../api/cliente';
import { useConexion, useCuentaAtras } from '../conexion/useConexion';
import { useSesion } from '../estado/sesion';
import { CampoNombreEquipo } from '../componentes/CampoNombreEquipo';
import { Conmutador } from '../componentes/Conmutador';
import { Icono, type NombreIcono } from '../componentes/Icono';
import { Insignia } from '../componentes/Insignia';
import type { ReactNode } from 'react';
import { NombreRecortado } from '../componentes/NombreRecortado';
import { mostrarAviso } from '../estado/avisos';
import {
  DESCRIPCION_DIFICULTAD,
  ETIQUETA_DIFICULTAD,
  ETIQUETA_NIVEL_NPC,
  ETIQUETA_RAREZA,
  etiquetaNPC,
  type Dificultad,
  type NivelNPC,
  type NivelRareza,
} from '../textos/niveles';
import { PantallaCargando } from '../componentes/Esqueleto';
import { Aviso } from '../componentes/Aviso';
import { SobreDecorativo } from '../componentes/SobreDecorativo';
import { ConfigDuelos } from '../componentes/ConfigDuelos';
import type { ConfigDuelos as Duelos } from '@fbd/domain';
import { Dialogo } from '../componentes/Dialogo';
import { DialogoApuesta } from '../componentes/DialogoApuesta';
import { Fragmentos } from '../componentes/Fragmentos';
import { textoPlazo } from '../textos/torneos';

/** Plazos por jornada de la modalidad compartida (spec 019, FR-041). */
const PLAZOS = [5, 15, 60, 240, 720, 1440] as const;

const ETIQUETA_MODO: Record<string, string> = {
  liga: 'Liga',
  playoff: 'Playoff',
  mixto: 'Mixto',
  duelos: 'Duelo de jugadores',
  ruleta: 'Ruleta',
};
const ICONO_MODO: Record<string, NombreIcono> = {
  liga: 'partidas',
  playoff: 'trofeo',
  mixto: 'escudo',
  duelos: 'duelo',
  ruleta: 'ruleta',
};

const AYUDA_INDEPENDIENTE =
  'Independiente: tras el draft, cada persona juega su copia del torneo a su ritmo contra los equipos de las demás.';
const AYUDA_COMPARTIDA =
  'Compartida: un solo torneo para todos, con un plazo para jugar el partido de cada jornada.';

/** Dato de la ficha del torneo: icono, etiqueta y valor; su explicación sale en la barra principal. */
function DatoFicha({
  icono,
  etiqueta,
  ayuda,
  children,
  testId,
}: {
  icono: NombreIcono;
  etiqueta: string;
  ayuda: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <li
      className="sala-dato"
      data-ayuda-titulo={etiqueta}
      data-ayuda={ayuda}
      data-testid={testId}
      tabIndex={0}
    >
      <Icono nombre={icono} tamano={18} />
      <span className="sala-dato-etiqueta">
        {etiqueta}
        <span className="solo-lectores">: </span>
      </span>
      <strong className="sala-dato-valor">{children}</strong>
    </li>
  );
}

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
  ruleta?: { tipo: 'comun' | 'individual'; formacion: string; estadoForma: boolean; turnos?: boolean } | null;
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
    api<{
      miParticipanteId: string | null;
      dificultad?: Dificultad;
      nivelRareza?: NivelRareza;
      apuesta?: number;
      modo?: string;
    }>(`/api/partidas/${partidaId}`)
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

  // Spec 019, ronda 4: «Jugar con personas» en la sala (publicar, modo de sincronía y plazo); solo el anfitrión.
  const cambiarSala = async (cuerpo: {
    publica?: true;
    modalidad?: 'compartida' | 'independiente';
    plazoJornadaMin?: number;
  }) => {
    setError(null);
    try {
      await api(`/api/partidas/${partidaId}/sala`, { metodo: 'PUT', cuerpo });
      if (cuerpo.publica) mostrarAviso('exito', 'Tu torneo ya aparece en «Buscar torneos»');
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : 'No se ha podido cambiar la sala');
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
      setError(
        e instanceof ErrorApi ? e.message : 'No te has podido unir a la partida. Vuelve a intentarlo.',
      );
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
        {aceptandoApuesta && (
          <DialogoApuesta
            apuesta={apuestaPartida}
            alAceptar={() => void unirse(true)}
            alCancelar={() => setAceptandoApuesta(false)}
          />
        )}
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

  const registrado = usuario?.tipo === 'registrado';
  const humanos = sala.participantes.filter((p) => p.tipo === 'humano').length;
  const compartida = sala.modalidad !== 'independiente';
  const conApuesta = (sala.apuesta ?? 0) > 0;
  const mio = sala.participantes.find((p) => p.id === yo);

  return (
    <main className="pantalla sala">
      <header className="cabecera-pantalla sala-cabecera">
        <div className="sala-titulo">
          <h1>Sala</h1>
          {/* Ronda 4: la configuración en una ficha compacta; cada dato se explica en la barra principal. */}
          <ul className="sala-ficha" aria-label="Configuración del torneo">
            <DatoFicha
              icono={ICONO_MODO[sala.modo ?? 'liga'] ?? 'partidas'}
              etiqueta="Modo"
              ayuda={`${ETIQUETA_MODO[sala.modo ?? 'liga']} con ${sala.participantes.length + sala.plazasLibres} equipos.`}
            >
              {ETIQUETA_MODO[sala.modo ?? 'liga']} · {sala.participantes.length + sala.plazasLibres}
            </DatoFicha>
            {dificultad && (
              <DatoFicha
                icono="rayo"
                etiqueta="Dificultad"
                ayuda={`${ETIQUETA_DIFICULTAD[dificultad]}: ${DESCRIPCION_DIFICULTAD[dificultad]}.`}
                testId="dificultad"
              >
                {ETIQUETA_DIFICULTAD[dificultad]}
              </DatoFicha>
            )}
            {/* Spec 013 (FR-016): el nivel de rareza, igual para todos; en la Ruleta no se aplica (FR-074). */}
            <DatoFicha
              icono="cartas"
              etiqueta="Rareza"
              ayuda={
                nivelRareza
                  ? 'Cuántas cartas de cada nivel lleva cada sobre del draft; es igual para todos.'
                  : 'La Ruleta no usa sobres: la rareza no se aplica.'
              }
              testId="rareza"
            >
              {nivelRareza ? ETIQUETA_RAREZA[nivelRareza] : 'No aplica'}
            </DatoFicha>
            <DatoFicha
              icono="partidas"
              etiqueta="Sincronía"
              ayuda={compartida ? AYUDA_COMPARTIDA : AYUDA_INDEPENDIENTE}
              testId="modalidad"
            >
              {compartida ? `Compartida · ${textoPlazo(sala.plazoJornadaMin ?? 60)}` : 'Independiente'}
            </DatoFicha>
            {sala.ruleta && (
              <DatoFicha
                icono="ruleta"
                etiqueta="Ruleta"
                ayuda={
                  sala.ruleta.tipo === 'comun'
                    ? 'Común: todos giran la misma ruleta y lo que sale se quita para todos.'
                    : 'Individual: cada uno gira su copia de la ruleta.'
                }
              >
                {sala.ruleta.tipo === 'comun' ? 'Común' : 'Individual'}
              </DatoFicha>
            )}
            {sala.ruleta && (
              <DatoFicha
                icono="flecha"
                etiqueta="Ritmo"
                ayuda={
                  sala.ruleta.turnos
                    ? 'Por turnos: en cada ronda tira uno tras otro y todos ven el giro, las cartas y la elección de cada uno.'
                    : 'A la vez: todos tiran y eligen al mismo tiempo.'
                }
              >
                {sala.ruleta.turnos ? 'Por turnos' : 'A la vez'}
              </DatoFicha>
            )}
            {conApuesta && (
              <DatoFicha
                icono="trofeo"
                etiqueta="Apuesta"
                ayuda="Cada persona aporta lo mismo al unirse; el mejor humano del torneo se lleva el bote."
              >
                <Fragmentos cantidad={sala.apuesta!} /> · bote <Fragmentos cantidad={sala.bote ?? 0} />
              </DatoFicha>
            )}
            {sala.publica && (
              <li
                className="sala-dato sala-dato-publica"
                data-ayuda="Tu torneo aparece en «Buscar torneos»: empieza al llenarse o cuando el anfitrión pulse «Empezar»."
              >
                <Insignia texto="Pública" />
              </li>
            )}
          </ul>
        </div>
        {restante !== null && (
          <p
            className="sala-cuenta"
            aria-live="off"
            data-ayuda={
              sala.publica
                ? 'Una sala pública se cancela si nadie la empieza en 60 minutos.'
                : 'Al llegar a cero, las plazas libres se rellenan con NPC y empieza el draft.'
            }
          >
            <span className="sala-cuenta-etiqueta">
              {sala.publica ? 'La sala caduca en' : 'El draft empezará en'}
            </span>
            <strong className="cifra-cartel">
              {Math.floor(restante / 60)}:{String(restante % 60).padStart(2, '0')}
            </strong>
            {sala.plazasLibres > 0 && (
              <span className="nota">{sala.plazasLibres} plazas libres se rellenarán con NPC</span>
            )}
          </p>
        )}
      </header>

      <div className="sala-rejilla">
        <section className="sala-mesa panel" aria-labelledby="titulo-mesa-sala">
          <header className="sala-mesa-cabecera">
            <h2 id="titulo-mesa-sala">Mesa del draft</h2>
            <span className="nota" data-ayuda="Personas en la mesa; el resto de plazas las ocupan NPC.">
              {humanos} {humanos === 1 ? 'persona' : 'personas'} · {sala.plazasLibres}{' '}
              {sala.plazasLibres === 1 ? 'plaza libre' : 'plazas libres'}
            </span>
          </header>
          {/* Ronda 4: «Jugar con personas», antes en «Nueva partida». Ronda 5: arriba, antes de la lista, por ser configuración. */}
          {registrado && (
            <section className="sala-personas" aria-labelledby="titulo-personas">
              <h3 id="titulo-personas">Jugar con personas</h3>
              <div className="sala-personas-acciones">
                <button
                  type="button"
                  className="secundario"
                  data-ayuda="Copia el enlace de invitación de esta sala para compartirlo con tus amigos: al abrirlo, se unen a tu mesa."
                  onClick={() => void copiarEnlace()}
                >
                  <Icono nombre="partidas" tamano={18} /> Copiar enlace
                </button>
                {esAnfitrion && (
                  <button
                    type="button"
                    className="secundario"
                    aria-pressed={sala.publica === true}
                    aria-disabled={sala.publica || undefined}
                    data-ayuda={
                      sala.publica
                        ? 'Ya eres anfitrión de un torneo público: aparece en «Buscar torneos» y empieza al llenarse o cuando pulses «Empezar». Caduca a los 60 minutos.'
                        : 'Hazte anfitrión: tu torneo aparece en «Buscar torneos» para que se una cualquiera. Empieza al llenarse o cuando pulses «Empezar».'
                    }
                    onClick={() => !sala.publica && void cambiarSala({ publica: true })}
                  >
                    <Icono nombre="estrella" tamano={18} />{' '}
                    {sala.publica ? 'Eres anfitrión' : 'Ser anfitrión'}
                  </button>
                )}
                <Link
                  className="boton secundario"
                  to="/buscar-torneos"
                  data-ayuda="Abre la lista de torneos públicos para elegir otro al que unirte (como «Buscar torneos» en Inicio)."
                >
                  <Icono nombre="lupa" tamano={18} /> Buscar partidas
                </Link>
              </div>
              <div className="sala-sincronia">
                <span className="sala-sincronia-etiqueta" id="etiqueta-sincronia">
                  Modo de sincronía
                </span>
                <Conmutador
                  etiqueta="Modo de sincronía"
                  izquierda={{
                    valor: 'independiente',
                    etiqueta: 'Independiente',
                    ayuda: AYUDA_INDEPENDIENTE,
                  }}
                  derecha={{ valor: 'compartida', etiqueta: 'Compartida', ayuda: AYUDA_COMPARTIDA }}
                  valor={compartida ? 'compartida' : 'independiente'}
                  bloqueado={
                    !esAnfitrion
                      ? `Solo el anfitrión elige el modo de sincronía. ${compartida ? AYUDA_COMPARTIDA : AYUDA_INDEPENDIENTE}`
                      : conApuesta
                        ? 'Un torneo con apuesta se juega siempre en la modalidad compartida.'
                        : null
                  }
                  onCambio={(modalidad) => void cambiarSala({ modalidad })}
                />
                {compartida && (
                  <label
                    className="sala-plazo"
                    data-ayuda="Tiempo para jugar el partido de cada jornada; quien deja pasar dos plazos sin jugar pasa a la IA."
                  >
                    <span>Plazo por jornada</span>
                    <select
                      value={sala.plazoJornadaMin ?? 60}
                      disabled={!esAnfitrion}
                      onChange={(e) => void cambiarSala({ plazoJornadaMin: Number(e.target.value) })}
                    >
                      {PLAZOS.map((m) => (
                        <option key={m} value={m}>
                          {textoPlazo(m)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </section>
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
                    <span
                      className={`punto ${p.conectado ? 'conectado' : ''}`}
                      role="img"
                      aria-label={p.conectado ? 'Conectado' : 'Desconectado'}
                    />
                    {p.esAnfitrion && <Insignia texto="Anfitrión" suave />}
                    {p.tipo === 'npc' && (
                      <span className={`etiqueta nivel-npc ${p.nivelNPC ?? ''}`}>
                        {etiquetaNPC(p.nivelNPC)}
                      </span>
                    )}
                  </span>
                </span>
                {esAnfitrion && p.expulsable && (
                  <button
                    type="button"
                    className="secundario participante-expulsar"
                    onClick={() => setExpulsando(p)}
                  >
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
            <div
              className="sala-npc"
              data-ayuda="Ocupa una plaza libre con un NPC del nivel que elijas; las que queden libres al empezar se rellenan según la dificultad."
            >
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

        </section>

        <aside className="sala-lateral">
          {(sala.modo === 'duelos' || sala.modo === 'ruleta') && sala.duelos && (
            <ConfigDuelos partidaId={partidaId!} duelos={sala.duelos} editable={esAnfitrion} />
          )}
          {mio && (
            <div className="panel sala-equipo">
              <CampoNombreEquipo
                partidaId={partidaId!}
                actual={mio.nombre}
                otros={sala.participantes.filter((p) => p.id !== yo).map((p) => p.nombre)}
                ajustado={mio.nombreAjustado}
              />
            </div>
          )}
          <div className="sala-explicacion">
            <SobreDecorativo className="sala-sobre" />
            <p className="nota">
              {sala.modo === 'ruleta'
                ? 'Once tiradas a la vez: en cada una sale una condición y eliges una de 4 cartas para un hueco de tu once.'
                : 'Cada participante abre un sobre de 8 cartas por ronda, se queda una y pasa el resto. Tres rondas: 24 jugadores.'}
            </p>
          </div>
        </aside>
      </div>
      {error && (
        <Aviso tipo="error">
          <p>{error}</p>
        </Aviso>
      )}
      {expulsando && (
        <Dialogo
          etiqueta="Expulsar de la sala"
          alEscape={() => setExpulsando(null)}
          alPulsarFondo={() => setExpulsando(null)}
        >
          <h2>¿Expulsar a {expulsando.nombre}?</h2>
          <p>No podrá volver a unirse a este torneo.{conApuesta && ' Se le devuelve la apuesta.'}</p>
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
        secundarios={[
          { etiqueta: esAnfitrion ? 'Cancelar torneo' : 'Salir de la sala', onClick: salirDeSala },
        ]}
        estado={
          esAnfitrion
            ? soloYo
              ? 'Solo estás tú: empieza contra la IA o invita con «Copiar enlace». Pasa el cursor por cada opción para ver qué hace.'
              : 'Empieza el draft cuando quieras; las plazas libres se rellenan con NPC.'
            : 'Esperando a que el anfitrión empiece el draft…'
        }
      />
    </main>
  );
}

/** Iniciales de un nombre de equipo para su distintivo («Sporting Faro» → «SF»). */
function iniciales(nombre: string): string {
  const palabras = nombre.split(/\s+/).filter((p) => p.length > 0 && !/^(de|del|la|el|los|las)$/i.test(p));
  return (
    palabras.length > 1 ? palabras[0]![0]! + palabras[1]![0]! : (palabras[0] ?? '?').slice(0, 2)
  ).toLocaleUpperCase('es');
}
