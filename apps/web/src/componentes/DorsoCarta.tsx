import type { CSSProperties } from 'react';
import { Escudo } from './arte/Escudo';

/**
 * Dorso de una carta (spec 019, FR-084): la imagen del dorso elegido y, encima y siempre en el centro, el escudo del
 * juego (ronda 5: las imágenes de los dorsos se hicieron contando con él). Sin imagen, el dorso de reserva del CSS.
 */
export function DorsoCarta({ imagen, className, tamanoEscudo = 72 }: { imagen: string | null | undefined; className?: string; tamanoEscudo?: number }) {
  return (
    <div
      className={className ? `apertura-carta-dorso ${className}` : 'apertura-carta-dorso'}
      style={imagen ? ({ '--dorso-imagen': `url(${imagen})` } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      <Escudo className="dorso-carta-escudo" tamano={tamanoEscudo} />
    </div>
  );
}
