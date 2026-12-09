/**
 * Ruleta del Modo Ruleta (spec 019, ronda 4): una rueda grande con todas las condiciones que quedan, una por casilla, y
 * el indicador arriba. Gira con una frenada larga (como las ruletas de sorteo), suena un tic cada vez que una casilla
 * pasa por el indicador y se detiene en la condición que ha mandado el servidor. Con `prefers-reduced-motion`, aparece
 * ya detenida. El giro se mueve con `transform` en cada fotograma (solo composición).
 */
import { useEffect, useRef } from 'react';
import { ticRuleta } from '../sonido/ruleta';
import { Icono } from './Icono';

export interface Casilla {
  indice: number;
  texto: string;
}

/** Ángulo (grados, sentido horario) de la casilla `i` de `n` que queda bajo el indicador de arriba con la rueda girada `giro`. */
export function casillaBajoIndicador(giro: number, n: number): number {
  const enRueda = (((-giro % 360) + 360) % 360) / (360 / n);
  return Math.floor(enRueda) % n;
}

/**
 * Giro final para que la casilla `ganadora` quede bajo el indicador tras `vueltas` vueltas completas; `desvio` (−0,5 a
 * 0,5) la deja algo fuera del centro para que no parezca calculado, sin salir nunca de la casilla.
 */
export function giroFinal(n: number, ganadora: number, vueltas: number, desvio = 0): number {
  const paso = 360 / n;
  return vueltas * 360 - (ganadora + 0.5 + Math.max(-0.4, Math.min(0.4, desvio)) * 0.8) * paso;
}

/** Frenada larga: rápida al principio y muy lenta al final. */
const frenada = (p: number) => 1 - (1 - p) ** 4;

const recortar = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1)}…` : t);

/** Punto de la circunferencia de radio `r` en el ángulo `a` (grados, horario desde arriba). */
const punto = (r: number, a: number) => [r * Math.sin((a * Math.PI) / 180), -r * Math.cos((a * Math.PI) / 180)] as const;

interface Props {
  casillas: readonly Casilla[];
  /** Índice (en `casillas`) de la condición que sale. */
  ganadora: number;
  duracionMs: number;
  /** false: la rueda ya está detenida (reconexión o movimiento reducido). */
  girar: boolean;
  /** Ronda 6: quieta hasta que quien tira pulsa; al pasar a false, gira. */
  esperando?: boolean;
  detenida: boolean;
  onFin: () => void;
}

export function RuedaRuleta({ casillas, ganadora, duracionMs, girar, esperando = false, detenida, onFin }: Props) {
  const disco = useRef<SVGGElement>(null);
  const fin = useRef(onFin);
  fin.current = onFin;
  const n = Math.max(casillas.length, 1);
  const paso = 360 / n;

  useEffect(() => {
    if (esperando) return;
    const el = disco.current;
    // Desvío y vueltas al azar en cada giro: solo es la animación, la condición la decide el servidor.
    const destino = giroFinal(n, ganadora, 6 + Math.floor(Math.random() * 3), Math.random() - 0.5);
    const reducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!el) return;
    if (!girar || reducido) {
      el.style.transform = `rotate(${destino}deg)`;
      const t = window.setTimeout(() => fin.current(), girar ? 600 : 0);
      return () => window.clearTimeout(t);
    }
    let inicio: number | null = null;
    let ultima = casillaBajoIndicador(0, n);
    let marco = 0;
    const cuadro = (ahora: number) => {
      inicio ??= ahora;
      const p = Math.min(1, (ahora - inicio) / duracionMs);
      const giro = destino * frenada(p);
      el.style.transform = `rotate(${giro}deg)`;
      const bajo = casillaBajoIndicador(giro, n);
      if (bajo !== ultima) {
        ultima = bajo;
        ticRuleta();
      }
      if (p < 1) marco = requestAnimationFrame(cuadro);
      else fin.current();
    };
    marco = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(marco);
    // Un giro por tirada: el componente se monta de nuevo con cada una y `esperando` solo pasa de true a false.
  }, [esperando]);

  // Letra según cuántas casillas hay: más pequeña cuantas más, entre 3 y 7 unidades sobre un radio de 100.
  const letra = Math.max(3, Math.min(7, 150 / n));
  const maxLetras = Math.round(Math.min(30, 160 / letra));
  return (
    <div className={detenida ? 'rueda-ruleta detenida' : esperando ? 'rueda-ruleta esperando' : 'rueda-ruleta'}>
      <span className="rueda-ruleta-indicador" aria-hidden="true" />
      <svg viewBox="-104 -104 208 208" className="rueda-ruleta-svg" role="img" aria-label={`Ruleta con ${casillas.length} condiciones`}>
        <circle r="103" className="rueda-ruleta-aro" />
        <g ref={disco}>
          {casillas.map((c, i) => {
            const [x1, y1] = punto(100, i * paso);
            const [x2, y2] = punto(100, (i + 1) * paso);
            const centro = (i + 0.5) * paso;
            return (
              <g key={c.indice} className={detenida && i === ganadora ? 'rueda-casilla ganadora' : 'rueda-casilla'}>
                {n === 1 ? (
                  <circle r="100" style={{ fill: 'var(--ruleta-1)' }} />
                ) : (
                  <path d={`M0 0L${x1} ${y1}A100 100 0 ${paso > 180 ? 1 : 0} 1 ${x2} ${y2}Z`} style={{ fill: `var(--ruleta-${(i % 8) + 1})` }} />
                )}
                <text transform={`rotate(${centro - 90})`} x="92" textAnchor="end" dominantBaseline="middle" style={{ fontSize: letra }}>
                  {recortar(c.texto, maxLetras)}
                </text>
              </g>
            );
          })}
        </g>
        <circle r="17" className="rueda-ruleta-centro" />
      </svg>
      <span className="rueda-ruleta-eje" aria-hidden="true">
        <Icono nombre="ruleta" tamano={34} />
      </span>
    </div>
  );
}
