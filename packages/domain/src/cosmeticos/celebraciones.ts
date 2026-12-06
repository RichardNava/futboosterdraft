/**
 * Validación de los datos de un cosmético (spec 012, data-model §2): `datos` obligatorio en las celebraciones y
 * prohibido en los demás tipos; duración positiva y, en las de juego, de 3 s como mucho (FR-009).
 */
import { cespedLegible, contrasteCesped } from './cesped';
import { DURACION_MAXIMA_CELEBRACION_JUEGO_MS, type TipoCosmetico } from './tipos';
import { NIVELES } from '../catalogo/tipos';

/** Devuelve los problemas encontrados (vacío si es válido). */
export function validarDatosCosmetico(tipo: TipoCosmetico, datos: unknown): string[] {
  // Spec 019 (data-model §7): dorso, marco y césped llevan sus datos y, hasta la imagen definitiva, `placeholder`.
  if (tipo === 'dorso' || tipo === 'marco' || tipo === 'cesped') return validarDatosNuevos(tipo, datos);
  if (tipo !== 'celebracion') return datos == null ? [] : ['Solo las celebraciones y los cosméticos de carta y campo llevan datos'];
  if (datos == null || typeof datos !== 'object') return ['Una celebración necesita datos'];
  const d = datos as Record<string, unknown>;
  const errores: string[] = [];
  if (d.clase !== 'juego' && d.clase !== 'secuencia') errores.push(`Clase de celebración desconocida: ${String(d.clase)}`);
  if (typeof d.duracionMs !== 'number' || !Number.isFinite(d.duracionMs) || d.duracionMs <= 0) errores.push('La duración debe ser mayor que 0');
  else if (d.clase === 'juego' && d.duracionMs > DURACION_MAXIMA_CELEBRACION_JUEGO_MS) {
    errores.push(`Una celebración de juego dura como mucho ${DURACION_MAXIMA_CELEBRACION_JUEGO_MS} ms`);
  }
  if (d.sonido !== undefined && typeof d.sonido !== 'string') errores.push('El sonido debe ser el nombre de un efecto');
  return errores;
}

/** Dorso, marco y césped (spec 019): el césped debe pasar el contraste de FR-087 para poder activarse. */
function validarDatosNuevos(tipo: 'dorso' | 'marco' | 'cesped', datos: unknown): string[] {
  const d = (datos ?? {}) as Record<string, unknown>;
  const errores: string[] = [];
  if (d.placeholder !== undefined && d.placeholder !== true) errores.push('`placeholder` solo puede ser true');
  if (tipo === 'marco' && typeof d.estilo !== 'string') errores.push('Un marco necesita su estilo');
  if (tipo === 'marco' && d.niveles !== undefined) {
    const n = d.niveles as Record<string, unknown> | null;
    if (!n || typeof n !== 'object' || !NIVELES.every((x) => typeof n[x] === 'string') || Object.keys(n).length !== NIVELES.length) {
      errores.push(`Un marco con niveles los necesita todos: ${NIVELES.join(', ')}`);
    }
  }
  if (d.lineas !== undefined && (tipo !== 'cesped' || d.lineas !== true)) errores.push('`lineas` solo puede ser true y solo en un césped');
  if (tipo === 'cesped') {
    const colores = d.colores;
    if (!Array.isArray(colores) || colores.length === 0 || !colores.every((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))) {
      errores.push('Un césped necesita sus colores de referencia (#rrggbb)');
    } else if (!cespedLegible(colores as string[], d.lineas === true)) {
      const c = contrasteCesped(colores as string[]);
      errores.push(`El césped no llega al contraste mínimo (texto ${c.texto}:1 de 4,5; gráficos ${c.graficos}:1 de 3)`);
    }
  }
  return errores;
}
