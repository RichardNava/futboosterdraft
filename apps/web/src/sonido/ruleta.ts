/**
 * Tic de la ruleta del Modo Ruleta (spec 019, ronda 4; docs/juego/sonidos.md): un clic seco cada vez que una casilla
 * pasa por el indicador, como una ruleta de verdad; al frenar, los tics se espacian solos. Se sintetiza en directo con
 * el contexto de audio compartido y respeta el interruptor de sonido.
 */
import { contextoAudio, FACTOR_VOLUMEN, sonidoActivado } from './sonido';

/** Volumen del tic, de oído: discreto, porque suena decenas de veces por giro. */
const GANANCIA_TIC = 0.18;

export function ticRuleta(): void {
  if (!sonidoActivado()) return;
  const c = contextoAudio();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const ganancia = c.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(2200, t);
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.025);
  ganancia.gain.setValueAtTime(GANANCIA_TIC * FACTOR_VOLUMEN, t);
  ganancia.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
  osc.connect(ganancia).connect(c.destination);
  osc.start(t);
  osc.stop(t + 0.05);
}
