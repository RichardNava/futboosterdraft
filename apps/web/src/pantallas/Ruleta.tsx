import { ANCHO_CAMPO, FORMACIONES, LARGO_CAMPO, TIEMPOS_RULETA, type FormacionId } from '@fbd/domain';
import type { CondicionVista, MsgRuletaEleccion, MsgRuletaEstado, MsgRuletaGiro, MsgRuletaTirada } from '@fbd/protocol';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useConexion, useCuentaAtras } from '../conexion/useConexion';
import { Aviso } from '../componentes/Aviso';
import { BarraPrincipal } from '../componentes/BarraPrincipal';
import { LineasCampo } from '../componentes/CampoEquipo';
import { CartaMesa } from '../componentes/CartaMesa';
import { retratoChapa } from '../componentes/CartaJugador';
import { PantallaCargando } from '../componentes/Esqueleto';
import { RuedaRuleta, type Casilla } from '../componentes/RuedaRuleta';
import { DorsoCarta } from '../componentes/DorsoCarta';
import { useMisCosmeticos } from '../componentes/aspectoCosmetico';
import { reproducir } from '../sonido/sonido';

type Estado = Omit<MsgRuletaEstado, 't'>;
type TiradaVista = Omit<MsgRuletaTirada, 't'>;
/**
 * Secuencia de cada ronda (spec 019, ronda 4): giro → lectura de la condición → volteo de las cartas → elección.
 * Ronda 6: antes del giro, la ruleta espera a que quien tira pulse o toque una tecla.
 */
type Fase = 'esperando' | 'girando' | 'leyendo' | 'volteando' | 'eligiendo';

/** Teclas que no tiran: las que se pulsan solas como modificador o para moverse fuera de la ruleta. */
const TECLAS_NEUTRAS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'Tab', 'Escape', 'CapsLock']);

interface Giro {
  clave: string;
  casillas: Casilla[];
  ganadora: number;
  animar: boolean;
}

/** Casillas de la rueda: las condiciones que quedan más la que sale, sin repetir y en el orden de la partida. */
function casillasDe(estado: Estado | null, condicion: CondicionVista): Casilla[] {
  const todas = new Map<number, Casilla>();
  for (const c of [...(estado?.condicionesRestantes ?? []), condicion])
    todas.set(c.indice, { indice: c.indice, texto: c.texto });
  return [...todas.values()].sort((a, b) => a.indice - b.indice);
}

const sitio = (x: number, y: number): CSSProperties => ({
  left: `${(y / ANCHO_CAMPO) * 100}%`,
  bottom: `${(x / LARGO_CAMPO) * 100}%`,
});

/**
 * Modo Ruleta (spec 019, US5; FR-063 a FR-073; ronda 4): la rueda aparece en grande con todas las condiciones que quedan,
 * gira con su sonido y se detiene en la que manda el servidor; tras una pausa para leerla, las cuatro cartas se voltean
 * una a una y quedan 30 s para elegir. El once se coloca en el mismo campo de Formación. Sin desplazamiento (Principio XI).
 */
export function Ruleta() {
  const { partidaId } = useParams();
  const navegar = useNavigate();
  const { dorso, cesped } = useMisCosmeticos();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [tirada, setTirada] = useState<TiradaVista | null>(null);
  const [giro, setGiro] = useState<Giro | null>(null);
  const [fase, setFase] = useState<Fase>('eligiendo');
  const [volteadas, setVolteadas] = useState(4);
  const [elegida, setElegida] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ultimoEstado = useRef<Estado | null>(null);
  ultimoEstado.current = estado;
  /** La tirada a la vista es la de otro (por turnos): su elección se anuncia. */
  const ajena = useRef(false);
  ajena.current = tirada?.propia === false;
  const tiradaActual = useRef<TiradaVista | null>(null);
  tiradaActual.current = tirada;
  /** Giro ya pedido al servidor (clave de la tirada), para no pedirlo dos veces con el clic y la tecla. */
  const giroPedido = useRef<string | null>(null);

  /** Empieza la secuencia de una tirada; `animar` es false si la ronda ya iba por la elección (reconexión). */
  const empezar = (t: TiradaVista, animar: boolean) => {
    setTirada(t);
    setElegida(null);
    setAviso(null);
    setError(null);
    if (!animar || t.elegida) {
      setGiro(null);
      setVolteadas(4);
      setFase('eligiendo');
      return;
    }
    setVolteadas(0);
    if (!t.condicion) {
      setGiro(null);
      setFase('volteando');
      return;
    }
    const casillas = casillasDe(ultimoEstado.current, t.condicion);
    setGiro({
      clave: `${t.ronda}-${t.giro}`,
      casillas,
      ganadora: casillas.findIndex((c) => c.indice === t.condicion!.indice),
      animar: true,
    });
    // Sin `girada` (servidor anterior), gira sola como antes.
    setFase(t.girada === false ? 'esperando' : 'girando');
  };

  const {
    conexion,
    estado: instantanea,
    conectada,
  } = useConexion(partidaId, (m) => {
    if (m.t === 'ruleta.estado') setEstado(m as unknown as Estado);
    else if (m.t === 'ruleta.tirada') empezar(m as unknown as TiradaVista, true);
    else if (m.t === 'ruleta.giro') {
      // Por turnos (ronda 6): quien tiene el turno ha pulsado y los demás ven el giro ahora.
      const g = m as unknown as MsgRuletaGiro;
      const t = tiradaActual.current;
      if (t && t.ronda === g.ronda && t.participante?.id === g.participante.id)
        setFase((f) => (f === 'esperando' ? 'girando' : f));
    }
    else if (m.t === 'ruleta.eleccion_auto')
      setAviso('Se acabó el tiempo: se ha elegido automáticamente la carta de más media que encaja.');
    else if (m.t === 'ruleta.eleccion') {
      // Por turnos (ronda 5): la elección de quien tira, a la vista de todos.
      const e = m as unknown as MsgRuletaEleccion;
      setTirada((t) =>
        t && t.ronda === e.ronda && t.participante?.id === e.participante.id
          ? { ...t, elegida: { jugadorId: e.jugador.id, hueco: e.hueco } }
          : t,
      );
      setFase('eligiendo');
      setVolteadas(4);
      if (ajena.current)
        setAviso(`${e.participante.nombre} elige a ${e.jugador.nombreCarta} para ${e.hueco}.`);
    } else if (m.t === 'ruleta.terminada') navegar(`/partidas/${partidaId}/plantillas`, { replace: true });
  });

  useEffect(() => {
    if (!instantanea) return;
    if (instantanea.fase === 'sala') navegar(`/partidas/${partidaId}/sala`, { replace: true });
    else if (instantanea.fase === 'ruleta') {
      const v = instantanea.vista as { ruleta: Estado | null; tirada: TiradaVista | null };
      setEstado(v.ruleta);
      ultimoEstado.current = v.ruleta;
      if (!v.tirada) return;
      // Recién empezada la ronda (al llegar de la sala), con la animación; si ya iba por la elección, directa a ella.
      const quedaMs = v.ruleta?.venceEn
        ? Date.parse(v.ruleta.venceEn) - (conexion?.ahoraServidor() ?? Date.now())
        : 0;
      empezar(v.tirada, v.tirada.girada === false || quedaMs > TIEMPOS_RULETA.eleccionS * 1000 + 1000);
    } else navegar(`/partidas/${partidaId}/plantillas`, { replace: true });
    // `empezar` y `conexion` no cambian el sentido de la instantánea.
  }, [instantanea, navegar, partidaId]);

  // Tras el giro, la condición se queda a la vista lo justo para leerla.
  useEffect(() => {
    if (fase !== 'leyendo') return;
    reproducir('revelacion');
    const t = window.setTimeout(() => setFase('volteando'), TIEMPOS_RULETA.lecturaMs);
    return () => window.clearTimeout(t);
  }, [fase]);

  // Las cartas se voltean una a una.
  useEffect(() => {
    if (fase !== 'volteando') return;
    if (volteadas >= 4) {
      setFase('eligiendo');
      return;
    }
    const t = window.setTimeout(() => {
      reproducir('volteo');
      setVolteadas((v) => v + 1);
    }, TIEMPOS_RULETA.volteoMs);
    return () => window.clearTimeout(t);
  }, [fase, volteadas]);

  const restante = useCuentaAtras(
    (fase === 'eligiendo' || fase === 'esperando') && !tirada?.elegida ? estado?.venceEn : null,
    conexion,
  );

  /** Ronda 6: quien tira gira su ruleta al pulsar o con una tecla; la tirada ya la ha decidido el servidor. */
  const tirar = () => {
    if (fase !== 'esperando' || !giro || !tirada || tirada.propia === false || giroPedido.current === giro.clave)
      return;
    giroPedido.current = giro.clave;
    setFase('girando');
    // El giro solo se anota (y, por turnos, se enseña a los demás): si falla, la animación sigue igual.
    void conexion?.enviar({ t: 'ruleta.girar', ronda: tirada.ronda }).catch(() => undefined);
  };
  const tirarConTecla = useRef(tirar);
  tirarConTecla.current = tirar;
  const esperaPropia = fase === 'esperando' && tirada?.propia !== false;
  useEffect(() => {
    if (!esperaPropia) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.repeat || TECLAS_NEUTRAS.has(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      tirarConTecla.current();
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [esperaPropia]);

  const elegir = async (jugadorId: number, hueco: string) => {
    if (!conexion || !tirada) return;
    setError(null);
    const ack = await conexion.enviar({ t: 'ruleta.elegir', ronda: tirada.ronda, jugadorId, hueco });
    if (!ack.ok) setError(ack.error?.mensaje ?? 'No se ha podido elegir');
    setElegida(null);
  };
  const tocarCarta = (jugadorId: number) => {
    const huecos = tirada?.huecosPosibles[String(jugadorId)] ?? [];
    if (huecos.length === 1) void elegir(jugadorId, huecos[0]!);
    else setElegida(jugadorId);
  };

  if (!estado || !tirada)
    return <PantallaCargando forma="filas" texto={conectada ? 'Girando la ruleta…' : 'Conectando…'} />;
  const yaElegida = tirada.elegida;
  // Por turnos se ven también las tiradas de los demás, pero solo se elige en la propia.
  const propia = tirada.propia !== false;
  const quien = tirada.participante?.nombre ?? '';
  const turnos = estado.turnos;
  const puedeElegir = fase === 'eligiendo' && !yaElegida && propia;
  const once = !propia && turnos ? turnos.onceActual : estado.once;
  const resaltados = new Set(elegida !== null ? (tirada.huecosPosibles[String(elegida)] ?? []) : []);
  const posiciones = FORMACIONES[estado.formacion as FormacionId]?.casillas ?? [];
  const condicion = tirada.condicion?.texto ?? 'Sin condición: cartas que encajan en tu once';
  const urgente = restante !== null && restante <= 10;

  return (
    <main className="pantalla ruleta">
      <section className="ruleta-mesa" aria-label="Tirada">
        <header className="ruleta-cabecera">
          <h1>Ronda {estado.ronda} de 11</h1>
          {turnos && (
            <ol
              className="ruleta-turnos"
              aria-label="Orden de la ronda"
              data-ayuda-titulo="Por turnos"
              data-ayuda="Cada ronda tira uno tras otro, y el orden rota. Ves el giro, las cartas y la elección de cada uno."
            >
              {turnos.orden.map((p) => (
                <li
                  key={p.id}
                  className={p.id === turnos.actual?.id ? 'actual' : undefined}
                  aria-current={p.id === turnos.actual?.id ? 'step' : undefined}
                >
                  {p.nombre}
                </li>
              ))}
            </ol>
          )}
          <span
            className={urgente ? 'ruleta-reloj urgente' : 'ruleta-reloj'}
            data-ayuda-titulo={propia ? 'Tiempo para elegir' : `Tiempo de ${quien}`}
            data-ayuda="Si se acaba, se elige sola la carta de más media que encaja en el once."
          >
            {restante !== null ? `${restante} s` : '—'}
          </span>
        </header>
        <p
          className="ruleta-condicion"
          aria-live="polite"
          data-ayuda-titulo="Condición de la ronda"
          data-ayuda="Las cuatro cartas cumplen esta condición."
        >
          {!propia && <span className="ruleta-condicion-quien">Tirada de {quien}: </span>}
          {fase === 'esperando' ? 'Ruleta por girar' : fase === 'girando' ? 'Girando…' : condicion}
        </p>
        <div className="ruleta-cartas" aria-label="Cartas de la tirada">
          {tirada.ofertas.map((j, i) => {
            const visible = i < volteadas;
            return (
              <div
                key={`${tirada.ronda}-${tirada.giro}-${j.id}`}
                className={`apertura-carta ruleta-carta ${visible ? 'girada' : 'salida'}`}
              >
                <DorsoCarta imagen={dorso} tamanoEscudo={56} />
                <div className="apertura-carta-frente" inert={!visible} aria-hidden={!visible}>
                  <CartaMesa
                    jugador={j}
                    seleccionada={elegida === j.id || yaElegida?.jugadorId === j.id}
                    onClick={puedeElegir ? () => tocarCarta(j.id) : undefined}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="ruleta-mensajes">
          {elegida !== null && <p className="nota">Toca el hueco resaltado del once donde la quieres.</p>}
          {aviso && (
            <Aviso tipo="informacion">
              <p>{aviso}</p>
            </Aviso>
          )}
          {error && (
            <Aviso tipo="error">
              <p>{error}</p>
            </Aviso>
          )}
        </div>
        {estado.condicionesUsadas.length > 0 && (
          <div
            className="ruleta-usadas"
            data-ayuda-titulo="Ya salieron"
            data-ayuda={
              estado.tipo === 'comun'
                ? 'Ruleta común: estas condiciones ya no vuelven a salir para nadie.'
                : 'Tu ruleta: estas condiciones ya no te vuelven a salir.'
            }
          >
            <h2 className="nota">Ya salieron</h2>
            <ul>
              {estado.condicionesUsadas.map((c: CondicionVista) => (
                <li key={c.indice}>{c.texto}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="ruleta-once" aria-label={propia ? 'Tu once' : `Once de ${quien}`}>
        {!propia && <h2 className="ruleta-once-titulo">Once de {quien}</h2>}
        <div
          className="campo campo-unico ruleta-campo"
          style={cesped}
          data-ayuda-titulo={propia ? 'Tu once' : `Once de ${quien}`}
          data-ayuda={`Formación ${estado.formacion}. Cada ronda se llena un hueco.`}
        >
          <LineasCampo />
          {posiciones.map((c) => {
            const carta = once[c.id];
            if (carta)
              return (
                <span key={c.id} className="ficha-equipo ruleta-ficha" style={sitio(c.zona.x, c.zona.y)}>
                  <span className="chapa">
                    {retratoChapa(carta.imagen) ? <img src={carta.imagen} alt="" /> : carta.media}
                  </span>
                  <span className="ficha-equipo-media">{Math.round(carta.media)}</span>
                  <span className="ficha-equipo-posicion">{c.etiqueta}</span>
                  <span className="ficha-equipo-nombre">{carta.nombreCarta}</span>
                </span>
              );
            return (
              <button
                key={c.id}
                type="button"
                className={resaltados.has(c.id) ? 'ruleta-hueco libre resaltado' : 'ruleta-hueco libre'}
                style={sitio(c.zona.x, c.zona.y)}
                disabled={!resaltados.has(c.id)}
                aria-label={`Hueco ${c.etiqueta}`}
                onClick={() => elegida !== null && void elegir(elegida, c.id)}
              >
                {c.etiqueta}
              </button>
            );
          })}
        </div>
        <p className="nota ruleta-rivales">
          {estado.rivales.eligieron} de {estado.rivales.total} rivales han elegido
        </p>
      </section>

      {giro && (fase === 'esperando' || fase === 'girando' || fase === 'leyendo') && (
        // El clic en cualquier parte del velo tira (ronda 6); con teclado, el botón o cualquier tecla.
        <div
          className={esperaPropia ? 'ruleta-velo por-tirar' : 'ruleta-velo'}
          role="dialog"
          aria-modal="true"
          aria-label="Giro de la ruleta"
          onClick={esperaPropia ? tirar : undefined}
        >
          <p className="ruleta-velo-quien">{propia ? 'Tu tirada' : `Tira ${quien}`}</p>
          <RuedaRuleta
            key={giro.clave}
            casillas={giro.casillas}
            ganadora={giro.ganadora}
            duracionMs={TIEMPOS_RULETA.giroMs}
            girar={giro.animar}
            esperando={fase === 'esperando'}
            detenida={fase === 'leyendo'}
            onFin={() => setFase('leyendo')}
          />
          {fase === 'esperando' ? (
            <div className="ruleta-velo-espera" aria-live="polite">
              {propia ? (
                <>
                  <button type="button" className="ruleta-tirar">
                    Tirar
                  </button>
                  <p className="nota">
                    Pulsa en la ruleta o toca cualquier tecla
                    {restante !== null ? ` · ${restante} s` : ''}
                  </p>
                </>
              ) : (
                <p className="nota">Esperando a que tire {quien}…</p>
              )}
            </div>
          ) : (
            <p
              className={fase === 'leyendo' ? 'ruleta-velo-condicion visible' : 'ruleta-velo-condicion'}
              aria-live="assertive"
            >
              {fase === 'leyendo' ? condicion : ' '}
            </p>
          )}
        </div>
      )}

      <BarraPrincipal
        principal={null}
        estado={
          fase === 'esperando'
            ? propia
              ? 'Pulsa o toca una tecla para tirar'
              : `Esperando a que tire ${quien}…`
            : fase === 'girando'
            ? 'Girando la ruleta…'
            : fase === 'leyendo' || fase === 'volteando'
              ? 'Repartiendo las cartas…'
              : !propia
                ? yaElegida
                  ? `${quien} ya ha elegido`
                  : `${quien} está eligiendo…`
                : yaElegida
                  ? 'Esperando a los demás…'
                  : elegida !== null
                    ? 'Toca el hueco del once'
                    : 'Elige una carta'
        }
      />
    </main>
  );
}
