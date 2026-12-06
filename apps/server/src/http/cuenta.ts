/**
 * Datos de la propia cuenta (spec 017, FR-055 y FR-056): descargar todo lo que el juego guarda de ella y elegir si recibe
 * por correo los avisos de las partidas. Solo cuentas registradas; borrar la cuenta sigue en `DELETE /api/cuenta`.
 */
import { and, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Auth } from '../auth/auth';
import { crearHooksSesion } from '../auth/rutas';
import type { BaseDatos } from '../persistencia/db';
import {
  avisos,
  cartasUsuario,
  compras,
  coleccionesUsuario,
  cosmeticosUsuario,
  movimientosFragmentos,
  participantes,
  partidas,
  modosUsuario,
  pasesPremium,
  perfilesUsuario,
  registroAdmin,
  saldosFragmentos,
  sesiones,
  usuarios,
} from '../persistencia/esquema/index';
import { errores } from './errores';

const CuerpoAvisosCorreo = z.object({ activo: z.boolean() });

/** Todo lo que se guarda de la cuenta, sin secretos: ni contraseña, ni tokens de sesión, ni quién la administró. */
export async function exportarDatos(db: BaseDatos, usuarioId: string) {
  const [cuenta] = await db
    .select({
      id: usuarios.id,
      apodo: usuarios.name,
      email: usuarios.email,
      rol: usuarios.rol,
      creadaEn: usuarios.createdAt,
      suspendidaEn: usuarios.suspendidaEn,
      terminosVersion: usuarios.terminosVersion,
      terminosAceptadosEn: usuarios.terminosAceptadosEn,
      avisosCorreo: usuarios.avisosCorreo,
    })
    .from(usuarios)
    .where(eq(usuarios.id, usuarioId));
  const deUsuario = <T extends { usuarioId: unknown }>(filas: T[]) => filas.map(({ usuarioId: _u, ...resto }) => resto);
  const plazas = await db.select().from(participantes).where(eq(participantes.usuarioId, usuarioId));
  const ids = [...new Set(plazas.map((p) => p.partidaId))];
  const susPartidas = ids.length
    ? await db.select({ id: partidas.id, modo: partidas.modo, estado: partidas.estado, creadaEn: partidas.creadaEn }).from(partidas).where(inArray(partidas.id, ids))
    : [];
  return {
    exportadoEn: new Date().toISOString(),
    cuenta,
    sesiones: await db.select({ creadaEn: sesiones.createdAt, caducaEn: sesiones.expiresAt, navegador: sesiones.userAgent }).from(sesiones).where(eq(sesiones.userId, usuarioId)),
    perfil: deUsuario(await db.select().from(perfilesUsuario).where(eq(perfilesUsuario.usuarioId, usuarioId)))[0] ?? null,
    coleccion: {
      cartas: deUsuario(await db.select().from(cartasUsuario).where(eq(cartasUsuario.usuarioId, usuarioId))),
      expansiones: deUsuario(await db.select().from(coleccionesUsuario).where(eq(coleccionesUsuario.usuarioId, usuarioId))),
      cosmeticos: deUsuario(await db.select().from(cosmeticosUsuario).where(eq(cosmeticosUsuario.usuarioId, usuarioId))),
    },
    economia: {
      saldo: (await db.select({ saldo: saldosFragmentos.saldo }).from(saldosFragmentos).where(eq(saldosFragmentos.usuarioId, usuarioId)))[0]?.saldo ?? 0,
      movimientos: deUsuario(await db.select().from(movimientosFragmentos).where(eq(movimientosFragmentos.usuarioId, usuarioId))),
      compras: deUsuario(await db.select().from(compras).where(eq(compras.usuarioId, usuarioId))),
      pasePremium: deUsuario(await db.select().from(pasesPremium).where(eq(pasesPremium.usuarioId, usuarioId)))[0] ?? null,
      modos: deUsuario(await db.select().from(modosUsuario).where(eq(modosUsuario.usuarioId, usuarioId))),
    },
    partidas: plazas.map(({ usuarioId: _u, ...p }) => ({ ...p, partida: susPartidas.find((x) => x.id === p.partidaId) ?? null })),
    avisos: deUsuario(await db.select().from(avisos).where(eq(avisos.usuarioId, usuarioId))),
    // Acciones de administración sobre la cuenta; sin quién las hizo (FR-047 lo guarda para el equipo, no para la cuenta).
    administracion: await db
      .select({ accion: registroAdmin.accion, valorAnterior: registroAdmin.valorAnterior, valorNuevo: registroAdmin.valorNuevo, motivo: registroAdmin.motivo, resultado: registroAdmin.resultado, fecha: registroAdmin.creadoEn })
      .from(registroAdmin)
      .where(and(eq(registroAdmin.objetoTipo, 'cuenta'), eq(registroAdmin.objetoId, usuarioId))),
  };
}

/** Rutas de los datos de la propia cuenta. */
export function registrarRutasCuenta(app: FastifyInstance, auth: Auth, db: BaseDatos): void {
  const { requiereRegistrado } = crearHooksSesion(auth);

  app.get('/api/cuenta/datos', { preHandler: requiereRegistrado }, async (req, reply) => {
    reply.header('cache-control', 'no-store').header('content-disposition', 'attachment; filename="futboosterdraft-mis-datos.json"');
    return exportarDatos(db, req.usuario!.id);
  });

  app.get('/api/cuenta/avisos-correo', { preHandler: requiereRegistrado }, async (req) => {
    const [fila] = await db.select({ activo: usuarios.avisosCorreo }).from(usuarios).where(eq(usuarios.id, req.usuario!.id));
    return { activo: fila?.activo ?? true };
  });

  app.put('/api/cuenta/avisos-correo', { preHandler: requiereRegistrado }, async (req) => {
    const cuerpo = CuerpoAvisosCorreo.safeParse(req.body);
    if (!cuerpo.success) throw errores.validacion('CUERPO_INVALIDO', 'Indica si quieres recibir los avisos por correo');
    await db.update(usuarios).set({ avisosCorreo: cuerpo.data.activo }).where(eq(usuarios.id, req.usuario!.id));
    return { activo: cuerpo.data.activo };
  });
}
