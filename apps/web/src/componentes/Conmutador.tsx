/**
 * Interruptor de dos opciones (spec 019, ronda 4): «Independiente | Compartida», «Común | Individual». Un botón con
 * `role="switch"`: encendido es la opción de la derecha. Las dos etiquetas se ven siempre y la elegida se resalta.
 * Cada opción puede llevar su explicación para la barra principal (`data-ayuda`).
 */
interface Opcion<T extends string> {
  valor: T;
  etiqueta: string;
  ayuda?: string;
}

interface Props<T extends string> {
  /** Nombre accesible del interruptor («Modo de sincronía»). */
  etiqueta: string;
  izquierda: Opcion<T>;
  derecha: Opcion<T>;
  valor: T;
  onCambio: (valor: T) => void;
  /** Motivo por el que no se puede cambiar (se lee en la barra principal y en `title`). */
  bloqueado?: string | null;
  className?: string;
}

export function Conmutador<T extends string>({ etiqueta, izquierda, derecha, valor, onCambio, bloqueado = null, className }: Props<T>) {
  const encendido = valor === derecha.valor;
  const actual = encendido ? derecha : izquierda;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={encendido}
      aria-label={`${etiqueta}: ${actual.etiqueta}`}
      aria-disabled={bloqueado ? true : undefined}
      title={bloqueado ?? undefined}
      className={['conmutador', className].filter(Boolean).join(' ')}
      data-ayuda-titulo={etiqueta}
      data-ayuda={bloqueado ?? actual.ayuda}
      onClick={() => !bloqueado && onCambio(encendido ? izquierda.valor : derecha.valor)}
    >
      <span className={encendido ? 'conmutador-opcion' : 'conmutador-opcion elegida'}>{izquierda.etiqueta}</span>
      <span className="conmutador-pista" aria-hidden="true">
        <span className="conmutador-boton" />
      </span>
      <span className={encendido ? 'conmutador-opcion elegida' : 'conmutador-opcion'}>{derecha.etiqueta}</span>
    </button>
  );
}
