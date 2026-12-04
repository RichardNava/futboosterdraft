import { FORMACIONES, type FormacionId } from '@fbd/domain';
import type { CondicionVista, MsgRuletaEstado, MsgRuletaTirada } from '@fbd/protocol';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useConexion, useCuentaAtras } from '../conexion/useConexion';
import { Aviso } from '../componentes/Aviso';
import { BarraPrincipal } from '../componentes/BarraPrincipal';
import { CartaMesa } from '../componentes/CartaMesa';
import { PantallaCargando } from '../componentes/Esqueleto';
import { reproducir } from '../sonido/sonido';

type Estado = Omit<MsgRuletaEstado, 't'>;
type TiradaVista = Omit<MsgRuletaTirada, 't'>;

/**
 * Modo Ruleta (spec 019, US5; FR-063 a FR-073; contracts/ui.md): a la izquierda la ruleta con su giro, la condición que
 * sale y las ya usadas; en el centro las 4 cartas; a la derecha el once en construcción con los huecos libres resaltados y
 * el tiempo. Si la carta cabe en varios huecos, se resaltan y se toca el hueco. Sin desplazamiento (Principio XI). Con
 * `prefers-reduced-motion`, la condición aparece con un fundido en lugar del giro (CSS).
 */
export function Ruleta() {
  const { partidaId } = useParams();
  const navegar = useNavigate();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [tirada, setTirada] = useState<TiradaVista | null>(null);
  const [elegida, setElegida] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { conexion, estado: instantanea, conectada } = useConexion(partidaId, (m) => {
    if (m.t === 'ruleta.estado') setEstado(m as unknown as Estado);
    else if (m.t === 'ruleta.tirada') {
      setTirada(m as unknown as TiradaVista);
      setElegida(null);
      setAviso(null);
      // Salen las 4 cartas de la tirada (docs/juego/sonidos.md).
      reproducir('volteo');
    } else if (m.t === 'ruleta.eleccion_auto') setAviso('Se acabó el tiempo: se ha elegido automáticamente la carta de más media que encaja.');
    else if (m.t === 'ruleta.terminada') navegar(`/partidas/${partidaId}/plantillas`, { replace: true });
  });

  useEffect(() => {
    if (!instantanea) return;
    if (instantanea.fase === 'sala') navegar(`/partidas/${partidaId}/sala`, { replace: true });
    else if (instantanea.fase === 'ruleta') {
      const v = instantanea.vista as { ruleta: Estado | null; tirada: TiradaVista | null };
      setEstado(v.ruleta);
      setTirada(v.tirada);
    } else navegar(`/partidas/${partidaId}/plantillas`, { replace: true });
  }, [instantanea, navegar, partidaId]);

  const restante = useCuentaAtras(estado?.venceEn, conexion);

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

  if (!estado || !tirada) return <PantallaCargando forma="filas" texto={conectada ? 'Girando la ruleta…' : 'Conectando…'} />;
  const yaElegida = tirada.elegida;
  const resaltados = new Set(elegida !== null ? (tirada.huecosPosibles[String(elegida)] ?? []) : []);
  const casillas = FORMACIONES[estado.formacion as FormacionId]?.casillas ?? [];

  return (
    <main className="pantalla ruleta">
      <section className="ruleta-rueda" aria-label="Ruleta">
        <h1>
          Ronda {estado.ronda} de 11
        </h1>
        <div className="ruleta-disco" key={`${tirada.ronda}-${tirada.giro}`} aria-hidden="true" />
        <p className="ruleta-condicion" aria-live="polite" key={`c-${tirada.ronda}-${tirada.giro}`}>
          {tirada.condicion ? tirada.condicion.texto : 'Sin condición: cartas que encajan en tu once'}
        </p>
        <h2 className="nota">Ya salieron</h2>
        <ul className="ruleta-usadas">
          {estado.condicionesUsadas.map((c: CondicionVista) => (
            <li key={c.indice}>{c.texto}</li>
          ))}
        </ul>
      </section>

      <section className="ruleta-ofertas" aria-label="Cartas de la tirada">
        <div className="ruleta-cartas">
          {tirada.ofertas.map((j) => (
            <CartaMesa key={j.id} jugador={j} seleccionada={elegida === j.id || yaElegida?.jugadorId === j.id} onClick={yaElegida ? undefined : () => tocarCarta(j.id)} />
          ))}
        </div>
        {elegida !== null && <p className="nota">Toca el hueco del once donde la quieres.</p>}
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
      </section>

      <section className="ruleta-once" aria-label="Tu once">
        <div className="ruleta-campo">
          {casillas.map((c) => {
            const carta = estado.once[c.id];
            const libre = !carta;
            return (
              <button
                key={c.id}
                type="button"
                className={['ruleta-hueco', libre ? 'libre' : '', resaltados.has(c.id) ? 'resaltado' : ''].filter(Boolean).join(' ')}
                style={{ left: `${(c.zona.y / 640) * 100}%`, bottom: `${(c.zona.x / 1000) * 100}%` }}
                disabled={!resaltados.has(c.id)}
                onClick={() => elegida !== null && void elegir(elegida, c.id)}
              >
                <span className="ruleta-hueco-etiqueta">{c.etiqueta}</span>
                {carta && <span className="ruleta-hueco-nombre">{carta.nombreCarta}</span>}
              </button>
            );
          })}
        </div>
        <p className="nota">
          {estado.rivales.eligieron} de {estado.rivales.total} rivales han elegido
        </p>
      </section>

      <BarraPrincipal
        principal={null}
        estado={
          restante !== null
            ? `Quedan ${Math.floor(restante / 60)}:${String(restante % 60).padStart(2, '0')} para elegir`
            : yaElegida
              ? 'Esperando a los demás…'
              : 'Elige una carta'
        }
      />
    </main>
  );
}
