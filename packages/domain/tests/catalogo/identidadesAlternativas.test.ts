/**
 * Revisión de las identidades alternativas del catálogo (spec 019, T102; FR-102, FR-103).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Jugador } from '../../src/catalogo/tipos';
import { revisarIdentidadesAlternativas } from '../../src/catalogo/validar';

const leer = (f: string) => (JSON.parse(readFileSync(fileURLToPath(new URL(`../../../../data/${f}`, import.meta.url)), 'utf-8')) as { jugadores: Jugador[] }).jugadores;

describe('revisarIdentidadesAlternativas', () => {
  const { identidad_alternativa: _alt, ...base } = leer('core-real.json')[0]!;
  const carta = (id: number, nombre: string, apellidos: string, alt?: Jugador['identidad_alternativa']): Jugador => ({
    ...base,
    id,
    nombre,
    apellidos,
    nombre_carta: apellidos,
    ...(alt ? { identidad_alternativa: alt } : {}),
  });

  it('cuenta cobertura y detecta repetidos y coincidencias con nombres reales (sin tildes ni mayúsculas)', () => {
    const r = revisarIdentidadesAlternativas([
      carta(1, 'Pedro', 'García', { nombre: 'Luis', apellidos: 'Montoro', nombre_carta: 'Montoro', imagen: '/cartas/a.webp', imagen_bg: '/cartas/b.webp' }),
      carta(2, 'Ana', 'Pérez', { nombre: 'Luis', apellidos: 'MONTORO', nombre_carta: 'Montoro' }),
      carta(3, 'Juan', 'Lopez', { nombre: 'Carlos', apellidos: 'Garcia', nombre_carta: 'Garcia' }),
      carta(4, 'Iván', 'Ruiz'),
    ]);
    expect(r).toMatchObject({ total: 4, conNombre: 3, completas: 1 });
    expect(r.errores.map((e) => e.id).sort()).toEqual([2, 3, 3]);
  });

  it('las 396 cartas del catálogo tienen nombre alternativo, sin repetidos ni nombres reales (T103)', () => {
    const r = revisarIdentidadesAlternativas([...leer('core-real.json'), ...leer('expansiones-reales.json')]);
    expect(r.total).toBe(396);
    expect(r.conNombre).toBe(396);
    expect(r.errores).toEqual([]);
  });
});
