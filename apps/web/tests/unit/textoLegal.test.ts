import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { marcadoATexto, TEXTOS_LEGALES } from '../../src/pantallas/TextoLegal';

/** Spec 017, lista de seguridad y cumplimiento: los textos legales se pintan como texto, sin HTML. */
const html = (md: string) => renderToStaticMarkup(createElement(Fragment, null, ...marcadoATexto(md)));

describe('textos legales', () => {
  it('títulos, párrafos, listas con líneas sangradas, enlaces internos y código', () => {
    const r = html('# Título\n\nUn párrafo\nen dos líneas.\n\n## Sección\n\n- Uno\n  sigue\n- Ver [reembolsos](/reembolsos) y `PUBLIC_URL`');
    expect(r).toBe('<h1>Título</h1><p>Un párrafo en dos líneas.</p><h2>Sección</h2><ul><li>Uno sigue</li><li>Ver <a href="/reembolsos">reembolsos</a> y <code>PUBLIC_URL</code></li></ul>');
  });

  it('el HTML y los enlaces externos o de script quedan como texto', () => {
    const r = html('<img src=x onerror=alert(1)> [x](javascript:alert(1)) [y](https://otro.test)');
    expect(r).not.toContain('<img');
    expect(r).not.toContain('<a');
    expect(r).toContain('&lt;img');
  });

  it('los cuatro borradores tienen su título', () => {
    for (const texto of Object.values(TEXTOS_LEGALES)) expect(html(texto)).toMatch(/^<h1>/);
  });
});
