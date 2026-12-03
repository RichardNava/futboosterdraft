/**
 * Autenticación (T026; research R12; FR-000).
 *
 * Better Auth con correo y contraseña y con sesiones anónimas para los invitados. Las rutas
 * públicas del contrato (/api/auth/invitado, /registro, /login, /logout, /api/me) llaman a `auth.api.*`.
 * Su `basePath` es solo interno: el manejador de Better Auth no se expone (spec 017, R6).
 */
import { randomUUID } from 'node:crypto';
import { rolEfectivo, tieneCaracteresNoPermitidos, type Rol, type RolAsignable } from '@fbd/domain';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { anonymous } from 'better-auth/plugins/anonymous';
import { eq } from 'drizzle-orm';
import type { Logger } from '../observabilidad/logger';
import type { BaseDatos } from '../persistencia/db';
import { cuentas, sesiones, usuarios, verificaciones } from '../persistencia/esquema/index';

interface OpcionesAuth {
  secreto: string;
  urlPublica: string;
  /** Al registrarse un invitado: pasa sus partidas al nuevo usuario antes de borrar el anónimo. */
  alVincularInvitado?: (invitadoId: string, nuevoUsuarioId: string) => Promise<void>;
  /** Envía el enlace para restablecer la contraseña (spec 013, FR-027). */
  enviarRecuperacion?: (email: string, enlace: string) => Promise<void>;
  /** Tras restablecer la contraseña: borra los fallos de login de la cuenta (spec 017, R5). */
  alRestablecerContrasena?: (email: string) => void;
  logger?: Logger;
}

export const CUENTA_SUSPENDIDA = 'CUENTA_SUSPENDIDA';
/**
 * Versión de los términos y la política de privacidad que se aceptan al registrarse (spec 017, FR-058). Mientras sean un
 * borrador sin revisión legal (docs/legal/), la versión lo dice; al aprobarlos se cambia por su fecha.
 */
export const VERSION_TERMINOS = 'borrador-2026-12-03';
export const MENSAJE_CUENTA_SUSPENDIDA = 'Tu cuenta está suspendida. Si crees que es un error, contacta con el equipo.';

/** Better Auth con correo y contraseña, invitados anónimos y sesiones en la base de datos. */
export function crearAuth(db: BaseDatos, opciones: OpcionesAuth) {
  return betterAuth({
    secret: opciones.secreto,
    baseURL: opciones.urlPublica,
    basePath: '/api/auth/ba',
    trustedOrigins: [opciones.urlPublica],
    // Solo errores y sin sus datos: los avisos de Better Auth incluyen correos (spec 017, FR-035).
    logger: { level: 'error', log: (_nivel, mensaje) => opciones.logger?.error(mensaje) },
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: { user: usuarios, session: sesiones, account: cuentas, verification: verificaciones },
    }),
    // `input: false`: nadie puede asignarse un rol al registrarse (spec 017, R16).
    user: {
      additionalFields: {
        rol: { type: 'string', input: false, required: false, defaultValue: 'jugador' },
        suspendidaEn: { type: 'date', input: false, required: false },
        terminosVersion: { type: 'string', input: false, required: false },
        terminosAceptadosEn: { type: 'date', input: false, required: false },
      },
    },
    // Solo se llega aquí con la contraseña correcta: el mensaje no revela la cuenta a terceros (spec 017, R19).
    databaseHooks: {
      // Solo se crea una cuenta registrada desde `/api/auth/registro`, que exige aceptar los términos (FR-058).
      user: {
        create: {
          before: async (usuario) =>
            (usuario as { isAnonymous?: boolean }).isAnonymous ? undefined : { data: { ...usuario, terminosVersion: VERSION_TERMINOS, terminosAceptadosEn: new Date() } },
        },
      },
      session: {
        create: {
          before: async (sesion) => {
            const [u] = await db.select({ suspendidaEn: usuarios.suspendidaEn }).from(usuarios).where(eq(usuarios.id, sesion.userId));
            if (u?.suspendidaEn) throw new APIError('FORBIDDEN', { code: CUENTA_SUSPENDIDA, message: MENSAJE_CUENTA_SUSPENDIDA });
          },
        },
      },
    },
    // Los tokens de recuperación se guardan con hash: una copia de la base de datos no permite usarlos (SEG-046).
    verification: { storeIdentifier: 'hashed' },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      revokeSessionsOnPasswordReset: true,
      // Sin esperar al correo: si no, el tiempo de respuesta revelaría si el email tiene cuenta.
      sendResetPassword: async ({ user, token }) => {
        void opciones.enviarRecuperacion?.(user.email, `${opciones.urlPublica}/?restablecer=${encodeURIComponent(token)}`);
      },
      onPasswordReset: async ({ user }) => opciones.alRestablecerContrasena?.(user.email),
    },
    plugins: [
      anonymous({
        generateName: () => `Invitado-${Math.floor(1000 + Math.random() * 9000)}`,
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await opciones.alVincularInvitado?.(anonymousUser.user.id, newUser.user.id);
        },
      }),
    ],
    advanced: {
      // Los ids los genera el servidor: las columnas id son texto sin valor por defecto.
      database: { generateId: () => randomUUID() },
      // El juego no usa la IP de la sesión y es un dato personal (spec 017, R4).
      ipAddress: { disableIpTracking: true },
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      },
    },
  });
}

export type Auth = ReturnType<typeof crearAuth>;

/** Usuario de la sesión según el modelo de datos (data-model §2.1). */
export interface UsuarioSesion {
  id: string;
  tipo: 'registrado' | 'invitado';
  apodo: string;
  email: string | null;
  /** Rol efectivo (spec 017, FR-040). */
  rol: Rol;
}

/** Usuario de la sesión a partir del de Better Auth (registrado o invitado). Nunca incluye `suspendidaEn`. */
export function aUsuarioSesion(user: { id: string; name: string; email: string; isAnonymous?: boolean | null; rol?: string | null }): UsuarioSesion {
  const invitado = user.isAnonymous === true;
  return {
    id: user.id,
    tipo: invitado ? 'invitado' : 'registrado',
    apodo: user.name,
    email: invitado ? null : user.email,
    rol: rolEfectivo(invitado, (user.rol ?? 'jugador') as RolAsignable),
  };
}

/** Apodo válido: 3–20 caracteres (data-model §2.1), sin HTML ni caracteres de control (spec 017, FR-031). */
export function apodoValido(apodo: unknown): apodo is string {
  if (typeof apodo !== 'string') return false;
  const limpio = apodo.trim();
  return limpio.length >= 3 && limpio.length <= 20 && !tieneCaracteresNoPermitidos(limpio);
}
