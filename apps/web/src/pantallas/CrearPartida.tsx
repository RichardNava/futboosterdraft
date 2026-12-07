import { enCache } from '../api/cache';
import type { RespuestaNivelesRareza } from '@fbd/protocol';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, ErrorApi } from '../api/cliente';
import { Aviso } from '../componentes/Aviso';
import { BarraPrincipal } from '../componentes/BarraPrincipal';
import { Icono } from '../componentes/Icono';
import { Fragmentos } from '../componentes/Fragmentos';
import { formatoFragmentos } from '../componentes/DialogoPagoPrueba';
import { SelectorTramos } from '../componentes/SelectorTramos';
import { Conmutador } from '../componentes/Conmutador';
import { SobreDecorativo } from '../componentes/SobreDecorativo';
import { mostrarAviso } from '../estado/avisos';
import { useSesion } from '../estado/sesion';
import {
  DESCRIPCION_DIFICULTAD,
  DESCRIPCION_RAREZA,
  ETIQUETA_DIFICULTAD,
  ETIQUETA_NIVEL_NPC,
  ETIQUETA_RAREZA,
  type Dificultad,
  type NivelNPC,
  type NivelRareza,
} from '../textos/niveles';

type Modo = 'liga' | 'playoff' | 'mixto' | 'duelos' | 'ruleta';

const PARTICIPANTES: Record<Modo, number[]> = {
  liga: [4, 5, 6, 7, 8],
  playoff: [4, 8, 16],
  mixto: [8],
  duelos: [4, 8, 16],
  // Ronda 5: con 2, solo la final; con 4, semifinales y final.
  ruleta: [2, 4],
};

/** Formulario de creación de partida (T052; FR-001). */
export function CrearPartida() {
  const usuario = useSesion((s) => s.usuario);
  const navegar = useNavigate();
  const esInvitado = usuario?.tipo === 'invitado';
  const [modo, setModo] = useState<Modo>('liga');
  const [numParticipantes, setNumParticipantes] = useState(4);
  // Spec 019: apuesta y tipo de ruleta. Ronda 4: «Jugar con personas» (pública, modalidad y plazo) pasa a la sala.
  const [apuesta, setApuesta] = useState(0);
  const [tipoRuleta, setTipoRuleta] = useState<'comun' | 'individual'>('comun');
  const [ritmoRuleta, setRitmoRuleta] = useState<'simultaneo' | 'turnos'>('simultaneo');
  const [npc, setNpc] = useState<NivelNPC[]>([]);
  const [dificultad, setDificultad] = useState<Dificultad>('normal');
  const [nivelRareza, setNivelRareza] = useState<NivelRareza>('moderado');
  const [niveles, setNiveles] = useState<RespuestaNivelesRareza | null>(
    () => enCache<RespuestaNivelesRareza>('/api/partidas/niveles-rareza', { fresco: true }) ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Spec 013 (FR-033): una clave por envío del formulario, que se reutiliza si ese envío se repite tras un fallo de red.
  const clave = useRef<string | null>(null);

  useEffect(() => {
    api<RespuestaNivelesRareza>('/api/partidas/niveles-rareza')
      .then(setNiveles)
      .catch(() => setNiveles(null));
  }, []);
  const estadoNivel = (n: NivelRareza) => niveles?.niveles.find((x) => x.nivel === n);
  // Spec 013, ronda 4: si algún nivel no es gratis (modo restringido sin pase premium), la sección se ve bloqueada en
  // Moderado hasta que se pulsa el botón del precio; el cobro sigue siendo al crear la partida y solo si el nivel no es Moderado.
  const [desbloqueada, setDesbloqueada] = useState(false);
  const costeRareza = niveles?.niveles.find((x) => x.estado === 'pago')?.coste;
  const rarezaBloqueada = !desbloqueada && !!niveles?.niveles.some((x) => x.estado !== 'gratis');
  const ayudaRareza = !rarezaBloqueada
    ? AYUDA_RAREZA
    : costeRareza
      ? `Para elegir la rareza del draft, paga ${costeRareza} fragmentos por este torneo o activa el pase premium, que desbloquea todos los niveles.`
      : 'Regístrate para elegir la rareza del draft: con una cuenta puedes pagarla por torneo o activar el pase premium.';

  // Spec 019, ronda 4: la Ruleta se compra aparte en la tienda («Modos de juego»).
  const ruletaBloqueada = esInvitado || (niveles !== null && !niveles.modos?.includes('ruleta'));
  const cambiarModo = (m: Modo) => {
    setModo(m);
    if (!PARTICIPANTES[m].includes(numParticipantes)) setNumParticipantes(PARTICIPANTES[m][0]!);
  };

  // Un invitado juega solo contra la IA: todas las demás plazas son NPC.
  const maxNpc = numParticipantes - 1;
  const plazasHumanas = esInvitado ? 1 : numParticipantes - Math.min(npc.length, maxNpc);
  // FR-040: la modalidad se elige en la sala; la apuesta (solo con el pase premium) obliga a la compartida.
  const variasPersonas = plazasHumanas > 1;
  const conApuesta = variasPersonas && !!niveles?.apuestas && apuesta > 0;
  const ruleta = modo === 'ruleta';
  const plazoInvalido = false;

  const enviar = async (e?: FormEvent) => {
    e?.preventDefault();
    if (enviando || plazoInvalido) return;
    setError(null);
    setEnviando(true);
    clave.current ??= crypto.randomUUID();
    try {
      const partida = await api<{ id: string }>('/api/partidas', {
        clave: clave.current,
        cuerpo: {
          modo,
          numParticipantes,
          ...(conApuesta ? { modalidad: 'compartida', apuesta } : {}),
          ...(ruleta
            ? {
                ruleta: {
                  tipo: tipoRuleta,
                  formacion: '4-3-3',
                  estadoForma: true,
                  ...(ritmoRuleta === 'turnos' ? { turnos: true } : {}),
                },
              }
            : {}),
          npc: npc.slice(0, maxNpc).map((nivel) => ({ nivel })),
          dificultad,
          nivelRareza: rarezaBloqueada || ruleta ? 'moderado' : nivelRareza,
          ...(esInvitado ? { plazasHumanas: 1 } : {}),
        },
      });
      clave.current = null;
      navegar(`/partidas/${partida.id}/sala`);
    } catch (err) {
      // Una respuesta del servidor es definitiva para esa clave: el siguiente envío lleva otra.
      if (err instanceof ErrorApi) clave.current = null;
      const d = err instanceof ErrorApi ? err.detalles : {};
      setError(
        err instanceof ErrorApi && err.codigo === 'SALDO_INSUFICIENTE' && conApuesta
          ? `No tienes fragmentos suficientes para la apuesta y el nivel de rareza: te faltan ${String(d.faltan)}.`
          : err instanceof ErrorApi && err.codigo === 'SALDO_INSUFICIENTE'
            ? `Este nivel cuesta ${String(d.precio)} fragmentos y tienes ${String(d.saldo)}: te faltan ${String(d.faltan)}.`
            : err instanceof ErrorApi && err.codigo === 'MODO_NO_ADQUIRIDO'
              ? 'La Ruleta se compra en la tienda, en «Modos de juego».'
              : err instanceof ErrorApi
                ? err.message
                : 'No se ha podido crear la partida. Comprueba la conexión y vuelve a intentarlo.',
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="pantalla crear-partida">
      <header className="cabecera-pantalla">
        <h1>Nueva partida</h1>
        <p className="entradilla">
          Elige el formato del torneo, cuántos equipos juegan y el nivel de los rivales.
        </p>
      </header>
      <div className="crear-partida-rejilla">
        {/* Spec 012, ronda 4: desde 720 px, las explicaciones van en la barra principal (`data-ayuda`) y caben sin desplazar; en estrecho (sin cursor), en su sitio. */}
        <form className="formulario crear-formulario" onSubmit={(e) => void enviar(e)}>
          {/* Ronda 2: dos columnas con su propia altura, para que ninguna se estire con huecos y todo quepa sin desplazar. */}
          <div className="crear-columna">
            <fieldset className="losetas crear-modo">
              <legend>Modo de juego</legend>
              {(['liga', 'playoff', 'mixto', 'duelos', 'ruleta'] as const).map((m) => {
                const bloqueado = m === 'ruleta' && ruletaBloqueada;
                const ayuda = bloqueado
                  ? `${DETALLE_MODO[m]} ${esInvitado ? 'Regístrate y cómpralo' : 'Cómpralo'} en la tienda, en «Modos de juego».`
                  : DETALLE_MODO[m];
                return (
                  <label
                    key={m}
                    className="loseta"
                    data-ayuda={ayuda}
                    data-bloqueada={bloqueado || undefined}
                  >
                    <input
                      type="radio"
                      name="modo"
                      checked={modo === m}
                      disabled={bloqueado}
                      onChange={() => cambiarModo(m)}
                    />
                    <Icono
                      nombre={bloqueado ? 'candado' : ICONO_MODO[m]}
                      tamano={26}
                      className="loseta-icono"
                    />
                    <span className="loseta-texto">
                      <strong>{ETIQUETA_MODO[m]}</strong>{' '}
                      {bloqueado && !esInvitado && (
                        <Link to="/tienda?seccion=modos" className="loseta-comprar">
                          Desbloquear
                        </Link>
                      )}
                      <span className="nota ayuda-en-sitio">{ayuda}</span>
                    </span>
                  </label>
                );
              })}
            </fieldset>

            <fieldset className="crear-rivales" data-ayuda={AYUDA_RIVALES}>
              <legend>Rivales controlados por la IA</legend>
              <p className="nota ayuda-en-sitio">{AYUDA_RIVALES}</p>
              <SelectorTramos
                titulo="Dificultad"
                className="tramos-dificultad"
                tramos={(Object.keys(ETIQUETA_DIFICULTAD) as Dificultad[]).map((d) => ({
                  valor: d,
                  etiqueta: ETIQUETA_DIFICULTAD[d],
                  descripcion: `${DESCRIPCION_DIFICULTAD[d]}.`,
                }))}
                valor={dificultad}
                onCambio={setDificultad}
              />
              {npc.length > 0 && (
                <ul className="lista-npc">
                  {npc.map((nivel, i) => (
                    <li key={i}>
                      <span className="lista-npc-numero" aria-hidden="true">
                        {i + 1}
                      </span>
                      <select
                        aria-label={`Nivel del NPC ${i + 1}`}
                        value={nivel}
                        onChange={(e) =>
                          setNpc(npc.map((n, j) => (j === i ? (e.target.value as NivelNPC) : n)))
                        }
                      >
                        {(Object.keys(ETIQUETA_NIVEL_NPC) as NivelNPC[]).map((n) => (
                          <option key={n} value={n}>
                            {ETIQUETA_NIVEL_NPC[n]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="secundario"
                        onClick={() => setNpc(npc.filter((_, j) => j !== i))}
                      >
                        Quitar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                className="secundario"
                disabled={npc.length >= maxNpc}
                data-ayuda={
                  esInvitado
                    ? `Como invitado, las ${maxNpc} plazas restantes son NPC: aquí eliges sus niveles.`
                    : 'Añade un NPC con el nivel que elijas; las plazas que nadie ocupe al empezar se rellenan solas.'
                }
                onClick={() => setNpc([...npc, 'intermedio'])}
              >
                Añadir NPC
              </button>
            </fieldset>
          </div>
          <div className="crear-columna">
            <fieldset className="crear-equipos" data-ayuda={AYUDA_EQUIPOS}>
              <legend>Equipos</legend>
              <label>
                Participantes
                <select
                  value={numParticipantes}
                  onChange={(e) => setNumParticipantes(Number(e.target.value))}
                >
                  {PARTICIPANTES[modo].map((n) => (
                    <option key={n} value={n}>
                      {n}
                      {n === 16 ? ' (dos drafts de 8)' : ''}
                      {ruleta ? (n === 2 ? ' (solo final)' : ' (semifinales y final)') : ''}
                    </option>
                  ))}
                </select>
              </label>
            </fieldset>

            {ruleta && (
              <fieldset className="crear-ruleta" data-ayuda={AYUDA_RULETA}>
                <legend>Ruleta</legend>
                <p className="nota ayuda-en-sitio">{AYUDA_RULETA}</p>
                {/* Ronda 4: interruptor en lugar del deslizador. */}
                <Conmutador
                  etiqueta="Tipo de ruleta"
                  izquierda={{
                    valor: 'comun',
                    etiqueta: 'Común',
                    ayuda: 'Común: todos giran la misma ruleta y lo que sale se quita para todos.',
                  }}
                  derecha={{
                    valor: 'individual',
                    etiqueta: 'Individual',
                    ayuda:
                      'Individual: cada uno gira su copia de la ruleta y lo que sale solo se quita de la suya.',
                  }}
                  valor={tipoRuleta}
                  onCambio={setTipoRuleta}
                />
                {/* Ronda 5: por turnos, cada uno ve la tirada y la elección de los demás. */}
                <Conmutador
                  etiqueta="Ritmo"
                  izquierda={{
                    valor: 'simultaneo',
                    etiqueta: 'A la vez',
                    ayuda:
                      'A la vez: todos tiran y eligen al mismo tiempo, sin ver lo que les sale a los demás.',
                  }}
                  derecha={{
                    valor: 'turnos',
                    etiqueta: 'Por turnos',
                    ayuda:
                      'Por turnos: en cada ronda tira uno tras otro y todos ven el giro, las cartas y la elección de cada uno.',
                  }}
                  valor={ritmoRuleta}
                  onCambio={setRitmoRuleta}
                />
              </fieldset>
            )}

            {ruleta ? (
              <fieldset
                className="crear-rareza"
                data-ayuda="La Ruleta no usa sobres: la rareza del draft no se aplica."
              >
                <legend>Rareza del draft</legend>
                <p className="nota">No aplica: en la Ruleta las cartas salen de las condiciones.</p>
              </fieldset>
            ) : (
              <fieldset
                className="crear-rareza"
                data-ayuda={ayudaRareza}
                data-bloqueada={rarezaBloqueada || undefined}
              >
                <legend>Rareza del draft</legend>
                <p className="nota ayuda-en-sitio">{ayudaRareza}</p>
                {rarezaBloqueada && (
                  <div className="rareza-bloqueo" data-ayuda={ayudaRareza}>
                    {/* Dos cadenas de esquina a esquina: eslabones con trazo discontinuo y sus huecos encima. */}
                    <svg
                      className="rareza-cadenas"
                      aria-hidden="true"
                      preserveAspectRatio="none"
                      viewBox="0 0 100 100"
                    >
                      {['M0 0L100 100', 'M100 0L0 100'].map((d) => (
                        <g key={d}>
                          <path d={d} className="eslabones" vectorEffect="non-scaling-stroke" />
                          <path d={d} className="huecos" vectorEffect="non-scaling-stroke" />
                        </g>
                      ))}
                    </svg>
                    <span className="rareza-candado">
                      <Icono nombre="candado" tamano={30} etiqueta="Rareza bloqueada" />
                    </span>
                    {costeRareza ? (
                      <div className="rareza-botones">
                        <button
                          type="button"
                          className="alternativa rareza-desbloquear"
                          aria-label={`${formatoFragmentos.format(costeRareza)} fragmentos: desbloquear la rareza en este torneo`}
                          data-ayuda={`Paga ${costeRareza} fragmentos para elegir la rareza del draft en este torneo; se cobran al crear la partida si el nivel no es Moderado.`}
                          onClick={() =>
                            (niveles?.saldo ?? 0) >= costeRareza
                              ? setDesbloqueada(true)
                              : mostrarAviso('error', 'No dispones de los fragmentos necesarios', {
                                  id: 'rareza-sin-fragmentos',
                                  duracionMs: 4000,
                                })
                          }
                        >
                          <Fragmentos cantidad={costeRareza} tamano={18} />
                        </button>
                        {/* Ronda 4: acceso directo a la compra del pase premium en la tienda. */}
                        <Link
                          to="/tienda?seccion=funcionalidades&sub=premium"
                          className="boton rareza-premium"
                          data-ayuda="Ve a la tienda a comprar el pase premium: todos los niveles de rareza del draft, gratis, en las partidas que crees."
                        >
                          <Icono nombre="rayo" tamano={18} /> Premium
                        </Link>
                      </div>
                    ) : null}
                  </div>
                )}
                <div className="rareza-selector" inert={rarezaBloqueada}>
                  <SelectorTramos
                    titulo="Rareza"
                    className="tramos-rareza"
                    tramos={(Object.keys(ETIQUETA_RAREZA) as NivelRareza[]).map((n) => {
                      const estado = estadoNivel(n);
                      return {
                        valor: n,
                        etiqueta: ETIQUETA_RAREZA[n],
                        descripcion: DESCRIPCION_RAREZA[n],
                        // Ronda 4: el precio va en el botón del bloqueo, no bajo cada nivel.
                        nota: estado?.estado === 'no_disponible' ? 'Con registro' : undefined,
                        desactivado: estado?.estado === 'no_disponible',
                      };
                    })}
                    valor={rarezaBloqueada ? 'moderado' : nivelRareza}
                    onCambio={setNivelRareza}
                  />
                </div>
              </fieldset>
            )}

            {/* Ronda 4: «Jugar con personas» está en la sala; aquí solo queda la apuesta, que se retiene al crear (FR-031). */}
            {!esInvitado && variasPersonas && niveles?.apuestas && (
              <fieldset className="crear-ritmo" data-ayuda={AYUDA_APUESTA}>
                <legend>Apuesta</legend>
                <p className="nota ayuda-en-sitio">{AYUDA_APUESTA}</p>
                <label className="crear-apuesta" data-ayuda={AYUDA_APUESTA}>
                  <span className="crear-plazo-etiqueta">
                    Apuesta: {apuesta > 0 ? <Fragmentos cantidad={apuesta} /> : 'sin apuesta'}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    value={apuesta}
                    onChange={(e) => setApuesta(Number(e.target.value))}
                    aria-valuetext={`${apuesta} fragmentos`}
                  />
                  {niveles.saldo !== null && (
                    <span className="nota ayuda-campo">
                      Tienes <Fragmentos cantidad={niveles.saldo} />
                    </span>
                  )}
                </label>
              </fieldset>
            )}
          </div>

          {error && (
            <Aviso tipo="error">
              <p>{error}</p>
            </Aviso>
          )}
        </form>

        {/* Resumen del torneo que se va a crear, con el sobre ilustrado. */}
        <aside className="crear-resumen" aria-label="Resumen de la partida">
          <SobreDecorativo className="crear-resumen-sobre" />
          <dl className="crear-resumen-datos">
            <div>
              <dt>Modo</dt>
              <dd>{ETIQUETA_MODO[modo]}</dd>
            </div>
            <div>
              <dt>Equipos</dt>
              <dd>{numParticipantes}</dd>
            </div>
            <div>
              <dt>Dificultad</dt>
              <dd>{ETIQUETA_DIFICULTAD[dificultad]}</dd>
            </div>
            <div>
              <dt>Rareza</dt>
              <dd>{ruleta ? 'No aplica' : ETIQUETA_RAREZA[nivelRareza]}</dd>
            </div>
            {ruleta && (
              <div>
                <dt>Ritmo</dt>
                <dd>{ritmoRuleta === 'turnos' ? 'Por turnos' : 'A la vez'}</dd>
              </div>
            )}
            <div>
              <dt>Draft</dt>
              <dd>{ruleta ? '11 tiradas de ruleta' : '3 sobres de 8 cartas'}</dd>
            </div>
            {conApuesta && (
              <div>
                <dt>Apuesta</dt>
                <dd>
                  <Fragmentos cantidad={apuesta} /> · compartida
                </dd>
              </div>
            )}
          </dl>
        </aside>
      </div>
      <BarraPrincipal
        principal={{
          etiqueta: 'Crear partida',
          onClick: () => enviar(),
          motivoDesactivado: plazoInvalido
            ? 'Corrige el plazo por jornada para crear la partida.'
            : enviando
              ? 'Creando la partida…'
              : null,
          ayuda: 'Crea la partida y abre la sala, donde esperas a los demás o empiezas el draft.',
        }}
        estado={
          <span className="solo-ancho">
            Pasa el cursor por cada opción para ver aquí qué significa. Invitar a otras personas y la
            modalidad se eligen en la sala.
          </span>
        }
      />
    </main>
  );
}

const ETIQUETA_MODO = {
  liga: 'Liga',
  playoff: 'Playoff',
  mixto: 'Mixto',
  duelos: 'Duelo de jugadores',
  ruleta: 'Ruleta',
} as const;

/** Icono de cada modo (spec 005, FR-060): todos tienen el suyo, con el mismo trazo. */
const ICONO_MODO = {
  liga: 'partidas',
  playoff: 'trofeo',
  mixto: 'escudo',
  duelos: 'duelo',
  ruleta: 'ruleta',
} as const;

const DETALLE_MODO = {
  liga: 'Ida y vuelta: todos contra todos.',
  playoff: 'Eliminatorias hasta la final.',
  mixto: 'Liga de 8 y después semifinales y final.',
  duelos: 'Eliminatorias por duelos entre jugadores, puesto por puesto.',
  ruleta: 'Arma tu once girando una ruleta de condiciones y juega por duelos.',
} as const;

const AYUDA_RULETA =
  'Once tiradas: en cada una sale una condición («Jugador de Inglaterra», «Regate 85 o más»…) y eliges una de 4 cartas que la cumplen para un hueco de tu once. La formación y el Estado de forma se eligen en la sala.';

const AYUDA_EQUIPOS = 'Cuántos equipos juegan el torneo; con 16, el draft se hace en dos grupos de 8.';
const AYUDA_RIVALES =
  'Decide el nivel de los NPC que rellenan plazas; los que añadas tú conservan su nivel. El relleno automático nunca usa el nivel PRO: solo tú, como anfitrión, puedes elegirlo.';
const AYUDA_RAREZA =
  'Cuántas cartas de cada nivel lleva cada sobre del draft. Es igual para todos los equipos de la partida.';
const AYUDA_APUESTA =
  'Con el pase premium: cada persona aporta lo mismo al unirse y el mejor humano del torneo se lleva el bote. Apostar obliga a la modalidad compartida. Invitar, publicar el torneo y la modalidad se eligen en la sala.';
