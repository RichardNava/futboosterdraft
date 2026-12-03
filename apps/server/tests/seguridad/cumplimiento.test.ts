/**
 * Controles de la lista de seguridad y cumplimiento (spec 017, FR-055 a FR-058): descarga de los datos de la cuenta,
 * baja de los correos de avisos y aceptación de los términos al registrarse.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { VERSION_TERMINOS } from '../../src/auth/auth';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { crearInvitado, crearRegistrado, iniciarServidorAtaque, peticion, type ServidorAtaque } from './ayudas';

describe('lista de seguridad y cumplimiento', () => {
  let bd: BdPruebas;
  let s: ServidorAtaque;
  const registrar = (cuerpo: Record<string, unknown>) =>
    peticion(s.url, '/api/auth/registro', { cuerpo: { email: `${randomUUID()}@pruebas.test`, password: 'contraseña-segura', apodo: 'Cumplidor', ...cuerpo } });

  beforeAll(async () => {
    bd = await iniciarBdPruebas();
    s = await iniciarServidorAtaque(bd);
  });
  beforeEach(() => bd.limpiar());
  afterAll(async () => {
    await s?.cerrar();
    await bd?.detener();
  });

  it('SEG-000: descargar los datos de otra cuenta, sin sesión o como invitado', async () => {
    expect((await peticion(s.url, '/api/cuenta/datos')).estado).toBe(401);
    expect((await peticion(s.url, '/api/cuenta/datos', { cookie: (await crearInvitado(s.url)).cookie })).estado).toBe(403);
    const a = await crearRegistrado(s.url);
    const b = await crearRegistrado(s.url);
    const r = await peticion(s.url, '/api/cuenta/datos', { cookie: a.cookie });
    expect(r.estado).toBe(200);
    expect(r.respuesta.headers.get('cache-control')).toContain('no-store');
    expect(r.respuesta.headers.get('content-disposition')).toContain('attachment');
    expect(r.cuerpo.cuenta).toMatchObject({ id: a.id, email: a.email });
    const texto = JSON.stringify(r.cuerpo);
    expect(texto).not.toContain(b.id);
    expect(texto).not.toContain(b.email);
    // Ni la contraseña (su hash), ni los tokens de sesión.
    const secretos = (await bd.db.execute<{ v: string }>(sql`select password as v from cuentas where password is not null union all select token from sesiones`)).rows;
    expect(secretos.length).toBeGreaterThan(0);
    for (const { v } of secretos) expect(texto).not.toContain(v);
  });

  it('SEG-000: entrar en una cuenta con un token de sesión leído de una copia de la base de datos', async () => {
    const u = await crearRegistrado(s.url);
    const nombre = u.cookie.split('=')[0]!;
    const [{ token }] = (await bd.db.execute<{ token: string }>(sql`select token from sesiones where usuario_id = ${u.id}`)).rows as [{ token: string }];
    expect((await peticion(s.url, '/api/me', { cookie: u.cookie })).estado).toBe(200);
    // La cookie lleva el token firmado con AUTH_SECRET, que no está en la base de datos: el token solo no basta.
    expect((await peticion(s.url, '/api/me', { cookie: `${nombre}=${token}` })).estado).toBe(401);
    expect((await peticion(s.url, '/api/me', { cookie: `${nombre}=${token}.firma-inventada` })).estado).toBe(401);
  });

  it('SEG-000: registrarse sin aceptar los términos ni declarar la edad', async () => {
    for (const aceptaTerminos of [undefined, false, 'true', 1]) {
      const r = await registrar(aceptaTerminos === undefined ? {} : { aceptaTerminos });
      expect(r.estado, String(aceptaTerminos)).toBe(400);
      expect(r.cuerpo.error.codigo).toBe('TERMINOS_NO_ACEPTADOS');
    }
    expect((await bd.db.execute(sql`select 1 from usuarios where not es_invitado`)).rows).toHaveLength(0);
    expect((await registrar({ aceptaTerminos: true })).estado).toBe(200);
    // Ni el cliente puede elegir la versión aceptada.
    expect((await registrar({ aceptaTerminos: true, terminosVersion: 'falsa', terminosAceptadosEn: '2000-01-01' })).estado).toBe(200);
    const filas = (await bd.db.execute<{ v: string; en: Date }>(sql`select terminos_version as v, terminos_aceptados_en as en from usuarios`)).rows;
    expect(filas).toHaveLength(2);
    for (const f of filas) {
      expect(f.v).toBe(VERSION_TERMINOS);
      expect(new Date(f.en).getFullYear()).toBeGreaterThan(2000);
    }
    await crearInvitado(s.url);
    expect((await bd.db.execute<{ v: string | null }>(sql`select terminos_version as v from usuarios where es_invitado`)).rows[0]!.v).toBeNull();
  });

  it('SEG-000: seguir recibiendo avisos por correo después de darse de baja', async () => {
    const u = await crearRegistrado(s.url);
    const partidaId: string = (await peticion(s.url, '/api/partidas', { cookie: u.cookie, cuerpo: { modo: 'liga', numParticipantes: 4 } })).cuerpo.id;
    const avisar = () => s.gestor.depsTorneo!.avisos.avisar([{ usuarioId: u.id, tipo: 'partida_cerrada', partidaId, texto: 'Aviso de prueba' }]);
    const recibidos = () => s.correos.filter((c) => c.includes('Aviso de prueba')).length;
    const esperar = async (n: number) => {
      for (let i = 0; i < 40 && recibidos() < n; i++) await new Promise((r) => setTimeout(r, 50));
      return recibidos();
    };
    expect((await peticion(s.url, '/api/cuenta/avisos-correo', { cookie: u.cookie })).cuerpo).toEqual({ activo: true });
    await avisar();
    expect(await esperar(1)).toBe(1);
    expect(s.correos.find((c) => c.includes('Aviso de prueba'))).toMatch(/perfil/);

    expect((await peticion(s.url, '/api/cuenta/avisos-correo', { metodo: 'PUT', cookie: u.cookie, cuerpo: { activo: 'no' } })).estado).toBe(400);
    expect((await peticion(s.url, '/api/cuenta/avisos-correo', { metodo: 'PUT', cookie: u.cookie, cuerpo: { activo: false } })).cuerpo).toEqual({ activo: false });
    await avisar();
    await new Promise((r) => setTimeout(r, 500));
    expect(recibidos()).toBe(1);
    // El aviso sigue en la bandeja.
    expect((await bd.db.execute(sql`select 1 from avisos where usuario_id = ${u.id}`)).rows).toHaveLength(2);
  });
});
