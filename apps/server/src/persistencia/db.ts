import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { contarConsulta, fase } from '../observabilidad/desglose';
import * as esquema from './esquema/index';

export type BaseDatos = NodePgDatabase<typeof esquema>;
/** La base de datos o una transacción abierta: lo que aceptan los métodos de escritura de los repositorios. */
export type Ejecutor = BaseDatos | Parameters<Parameters<BaseDatos['transaction']>[0]>[0];

export interface ConexionBD {
  db: BaseDatos;
  pool: pg.Pool;
  cerrar(): Promise<void>;
}

/**
 * Conexiones simultáneas a PostgreSQL. Cada partida escribe desde su actor; con 100 partidas activas
 * (SC-017), 10 conexiones hacían esperar a los comandos (T140), y con la modalidad independiente también 25 (spec 019,
 * `carga-independiente.md`). Se ajusta con `DB_POOL_MAX`; PostgreSQL admite 100 por defecto.
 */
const POOL_POR_DEFECTO = 50;

/** Conexión a PostgreSQL con su pool y Drizzle. */
export function conectar(url: string): ConexionBD {
  const pool = new pg.Pool({ connectionString: url, max: Number(process.env.DB_POOL_MAX ?? POOL_POR_DEFECTO) });
  medirConsultas(pool);
  // Un cliente inactivo que pierde la conexión (PostgreSQL reiniciado o parado) emite 'error' en el pool; sin oyente,
  // Node lo trata como no capturado y tumba el proceso. pg ya descarta ese cliente: basta con anotarlo.
  pool.on('error', (err) => {
    if (!pool.ending) console.error('Conexión inactiva a PostgreSQL perdida:', err.message);
  });
  const db = drizzle(pool, { schema: esquema });
  return { db, pool, cerrar: () => pool.end() };
}

/**
 * Fase `bd` del desglose (spec 010): cada consulta, con la espera de una conexión libre. `pool.query` usa
 * `connect` con callback, que no se envuelve; las transacciones de Drizzle usan `connect()` sin argumentos
 * y consultan con ese cliente, que se envuelve solo mientras lo tiene la transacción. Así cada consulta se
 * cuenta una vez y en el contexto de quien la hace.
 */
function medirConsultas(pool: pg.Pool): void {
  const consultar = <F extends (...a: never[]) => unknown>(query: F) =>
    ((...a: Parameters<F>) => fase('bd', () => (contarConsulta(), query(...a)))) as unknown as F;
  pool.query = consultar(pool.query.bind(pool));
  const conectarOriginal = pool.connect.bind(pool) as (...a: unknown[]) => unknown;
  pool.connect = ((...a: unknown[]) => {
    if (a.length) return conectarOriginal(...a);
    return fase('bd', () => conectarOriginal() as Promise<pg.PoolClient>).then((cliente) => {
      const query = consultar(cliente.query.bind(cliente));
      return new Proxy(cliente, {
        get: (c, p) => (p === 'query' ? query : Reflect.get(c, p, c)),
      });
    });
  }) as typeof pool.connect;
}

/** `DATABASE_URL`; lanza si no está definida. */
export function urlBaseDatos(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta la variable de entorno DATABASE_URL (ver .env.example)');
  return url;
}
