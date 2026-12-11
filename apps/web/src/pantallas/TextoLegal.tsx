/**
 * Textos legales (spec 017, lista de seguridad y cumplimiento): privacidad, términos, reembolsos y aviso legal. La fuente
 * son los borradores de `docs/legal/`; mientras no estén aprobados, en producción solo se dice que están en revisión.
 */
import type { ReactNode } from 'react';
import avisoLegal from '../../../../docs/legal/aviso-legal.md?raw';
import privacidad from '../../../../docs/legal/privacidad.md?raw';
import reembolsos from '../../../../docs/legal/reembolsos.md?raw';
import terminos from '../../../../docs/legal/terminos.md?raw';
import { Aviso } from '../componentes/Aviso';
import { PieLegal } from '../componentes/PieLegal';

/**
 * Pásalo a `true` cuando los textos estén completos y revisados (docs/legal/README.md). Mientras sea `false`, la compilación
 * de producción descarta los borradores, y con ellos los datos del titular: no llegan al bundle (comprobado el 2026-12-03).
 */
export const TEXTOS_LEGALES_PUBLICADOS = false;

export const TEXTOS_LEGALES = { privacidad, terminos, reembolsos, 'aviso-legal': avisoLegal } as const;
export type TextoLegalId = keyof typeof TEXTOS_LEGALES;

/** Enlaces internos (`[texto](/ruta)`) y código (`texto`) dentro de una línea; el resto, texto tal cual. */
function enLinea(texto: string): ReactNode[] {
  return texto.split(/(\[[^\]]+\]\(\/[^)\s]*\)|`[^`]+`)/).map((trozo, i) => {
    const enlace = /^\[([^\]]+)\]\((\/[^)\s]*)\)$/.exec(trozo);
    if (enlace) return <a key={i} href={enlace[2]}>{enlace[1]}</a>;
    if (trozo.startsWith('`') && trozo.endsWith('`') && trozo.length > 1) return <code key={i}>{trozo.slice(1, -1)}</code>;
    return trozo;
  });
}

/** Markdown mínimo de los borradores: títulos, párrafos y listas. Sin HTML: todo se pinta como texto. */
export function marcadoATexto(md: string): ReactNode[] {
  const bloques: ReactNode[] = [];
  // Los borradores pueden llegar con CRLF (copia de trabajo en Windows).
  for (const [i, bloque] of md.replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/).entries()) {
    const lineas = bloque.split('\n');
    const titulo = /^(#{1,3}) (.*)$/.exec(lineas[0]!);
    if (titulo) {
      const nivel = titulo[1]!.length;
      bloques.push(nivel === 1 ? <h1 key={i}>{titulo[2]}</h1> : nivel === 2 ? <h2 key={i}>{titulo[2]}</h2> : <h3 key={i}>{titulo[2]}</h3>);
    } else if (lineas.every((l) => /^- |^ {2}/.test(l))) {
      // Los elementos de una lista pueden seguir en la línea siguiente, sangrada.
      const elementos = bloque.split(/\n(?=- )/).map((e) => e.replace(/^- /, '').replace(/\n\s+/g, ' '));
      bloques.push(<ul key={i}>{elementos.map((e, j) => <li key={j}>{enLinea(e)}</li>)}</ul>);
    } else {
      bloques.push(<p key={i}>{enLinea(lineas.join(' '))}</p>);
    }
  }
  return bloques;
}

export function TextoLegal({ id }: { id: TextoLegalId }) {
  if (import.meta.env.PROD && !TEXTOS_LEGALES_PUBLICADOS) {
    return (
      <main className="pantalla texto-legal">
        <h1>Texto en revisión</h1>
        <p>Este texto se está revisando y se publicará antes de abrir el juego al público.</p>
      </main>
    );
  }
  return (
    <main className="pantalla texto-legal">
      {!TEXTOS_LEGALES_PUBLICADOS && (
        <Aviso tipo="advertencia">
          <p>Borrador sin revisión legal: no está publicado.</p>
        </Aviso>
      )}
      {marcadoATexto(TEXTOS_LEGALES[id])}
      <PieLegal />
    </main>
  );
}
