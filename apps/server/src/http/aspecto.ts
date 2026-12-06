/**
 * Aspecto del perfil: escudo y diseño del sobre (spec 011, contracts/http-api.md «Aspecto»; data-model §4).
 *
 * - `GET /api/perfil/aspecto` (sesión): un invitado recibe la respuesta fija del contrato.
 * - `PUT /api/perfil/aspecto` (registrados): cada id debe estar disponible y ser del tipo correcto (FR-009).
 * - Spec 012: también la celebración de gol (null = la del juego) y el modo de incidencias contra un NPC.
 * - Spec 019, ronda 3: carrusel de escudo, celebración, dorso, marco y césped (`carruseles`); con él en uso, cada campo
 *   devuelve el último que salió (lo saca `identidadInicial` al entrar en cada partida).
 * - `POST /api/perfil/aspecto/sobre-siguiente` (sesión): avanza la baraja del carrusel con la fila del perfil
 *   bloqueada, así que dos aperturas a la vez no sacan el mismo diseño de la misma vuelta.
 */
import { randomUUID } from 'node:crypto';
import {
  actualDelCarrusel,
  escudoAsignado,
  limpiarCarrusel,
  TIPOS_CARRUSEL,
  type Carruseles,
  type TipoCarrusel,
  limpiarPreferenciasSobre,
  Rng,
  semillaDesdeTexto,
  siguienteSobre,
  SOBRE_ORIGINAL,
  sobreActual,
  MODO_INCIDENCIAS_POR_DEFECTO,
  type ModoIncidencias,
  type PreferenciasSobre,
} from '@fbd/domain';
import { CuerpoAspecto, type Aspecto, type RespuestaSobreSiguiente } from '@fbd/protocol';
import type { FastifyInstance } from 'fastify';
import type { ServiciosPartida as Servicios } from '../actores/servicios';
import type { Auth } from '../auth/auth';
import { crearHooksSesion } from '../auth/rutas';
import type { Ejecutor } from '../persistencia/db';
import { errores } from './errores';

type Deps = Pick<Servicios, 'db' | 'repoPerfiles' | 'cosmeticos' | 'reloj'>;

const ASPECTO_INVITADO: Aspecto = {
  escudo: null,
  escudoAsignado: false,
  sobreFavorito: SOBRE_ORIGINAL,
  sobreCarrusel: false,
  sobresMarcados: [],
  sobreActual: SOBRE_ORIGINAL,
  celebracion: null,
  modoIncidencias: MODO_INCIDENCIAS_POR_DEFECTO,
  dorso: null,
  marco: null,
  cesped: null,
  carruseles: carruselesVista({}),
};

/** Encendido y marcados de cada tipo, para la respuesta. */
function carruselesVista(c: Carruseles): Aspecto['carruseles'] {
  return Object.fromEntries(TIPOS_CARRUSEL.map((t) => [t, { activo: c[t]?.activo ?? false, marcados: c[t]?.marcados ?? [] }])) as Aspecto['carruseles'];
}

/** Aspecto guardado con los ids que ya no están disponibles descartados (retirados sin poseerlos). */
async function leer(deps: Deps, usuarioId: string, ejecutor: Ejecutor = deps.db, forUpdate = false) {
  const quien = { id: usuarioId, tipo: 'registrado' as const };
  const guardado = await deps.repoPerfiles.obtenerAspecto(usuarioId, ejecutor, forUpdate);
  const disponibles = await deps.cosmeticos.disponibles(quien, undefined, ejecutor);
  const escudo = guardado.escudo !== null && disponibles.has(guardado.escudo) ? guardado.escudo : null;
  const celebracion = guardado.celebracion !== null && disponibles.has(guardado.celebracion) ? guardado.celebracion : null;
  // Spec 019 (FR-089): uno retirado sin poseerlo vuelve al de por defecto.
  const vigente = (id: string | null) => (id !== null && disponibles.has(id) ? id : null);
  return {
    escudo,
    celebracion,
    modoIncidencias: guardado.modoIncidencias,
    dorso: vigente(guardado.dorso),
    marco: vigente(guardado.marco),
    cesped: vigente(guardado.cesped),
    sobre: limpiarPreferenciasSobre(guardado, disponibles),
    carruseles: Object.fromEntries(Object.entries(guardado.carruseles).map(([t, c]) => [t, limpiarCarrusel(c, disponibles)])) as Carruseles,
    disponibles,
  };
}

function respuesta(
  deps: Deps,
  usuarioId: string,
  {
    escudo,
    sobre,
    celebracion,
    modoIncidencias,
    dorso,
    marco,
    cesped,
    carruseles,
  }: {
    escudo: string | null;
    sobre: PreferenciasSobre;
    celebracion: string | null;
    modoIncidencias: ModoIncidencias;
    dorso: string | null;
    marco: string | null;
    cesped: string | null;
    carruseles: Carruseles;
  },
): Aspecto {
  const actual = (t: TipoCarrusel, elegido: string | null) => actualDelCarrusel(carruseles[t]) ?? elegido;
  const escudoVisto = actual('escudo', escudo);
  return {
    celebracion: actual('celebracion', celebracion),
    modoIncidencias,
    dorso: actual('dorso', dorso),
    marco: actual('marco', marco),
    cesped: actual('cesped', cesped),
    carruseles: carruselesVista(carruseles),
    escudo: escudoVisto ?? escudoAsignado(usuarioId, deps.cosmeticos.gratuitos('escudo')),
    escudoAsignado: escudoVisto === null,
    sobreFavorito: sobre.sobreFavorito ?? SOBRE_ORIGINAL,
    sobreCarrusel: sobre.sobreCarrusel,
    sobresMarcados: sobre.sobresMarcados,
    sobreActual: sobreActual(sobre),
  };
}

/** Rutas del aspecto de la cuenta: escudo, sobre y celebración. */
export function registrarRutasAspecto(app: FastifyInstance, auth: Auth, deps: Deps): void {
  const { requiereSesion } = crearHooksSesion(auth);

  app.get('/api/perfil/aspecto', { preHandler: requiereSesion }, async (req): Promise<Aspecto> => {
    if (req.usuario!.tipo !== 'registrado') return ASPECTO_INVITADO;
    return respuesta(deps, req.usuario!.id, await leer(deps, req.usuario!.id));
  });

  app.put('/api/perfil/aspecto', { preHandler: requiereSesion }, async (req): Promise<Aspecto> => {
    if (req.usuario!.tipo !== 'registrado') throw errores.prohibido('SOLO_REGISTRADOS', 'El perfil es solo para usuarios registrados');
    const cuerpo = CuerpoAspecto.safeParse(req.body);
    if (!cuerpo.success) throw errores.validacion('CUERPO_INVALIDO', 'Aspecto mal formado');
    const usuarioId = req.usuario!.id;
    const { escudo, sobreFavorito, sobreCarrusel, sobresMarcados, celebracion, modoIncidencias, dorso, marco, cesped, carruseles } = cuerpo.data;
    const { disponibles, carruseles: guardados } = await leer(deps, usuarioId);
    const tipoDe = (id: string) => deps.cosmeticos.cosmetico(id)?.tipo;
    const exigir = (id: string, tipo: 'escudo' | 'sobre' | 'celebracion' | 'dorso' | 'marco' | 'cesped') => {
      if (tipoDe(id) !== tipo || !disponibles.has(id)) throw errores.regla('COSMETICO_NO_DISPONIBLE', `El cosmético ${id} no está disponible para tu cuenta`, { id });
    };
    if (escudo) exigir(escudo, 'escudo');
    if (sobreFavorito !== undefined) exigir(sobreFavorito, 'sobre');
    for (const id of sobresMarcados ?? []) exigir(id, 'sobre');
    if (celebracion) exigir(celebracion, 'celebracion');
    // Spec 019 (FR-082): solo los poseídos o gratuitos de su tipo.
    if (dorso) exigir(dorso, 'dorso');
    if (marco) exigir(marco, 'marco');
    if (cesped) exigir(cesped, 'cesped');
    // Spec 019, ronda 3: cambiar el encendido o los marcados de un carrusel empieza una vuelta nueva.
    let nuevos: Carruseles | undefined;
    if (carruseles) {
      nuevos = { ...guardados };
      for (const t of TIPOS_CARRUSEL) {
        const cambio = carruseles[t];
        if (!cambio) continue;
        for (const id of cambio.marcados ?? []) exigir(id, t);
        const previo = guardados[t];
        nuevos[t] = {
          activo: cambio.activo ?? previo?.activo ?? false,
          marcados: cambio.marcados ? [...new Set(cambio.marcados)] : (previo?.marcados ?? []),
          baraja: [],
          ultimo: previo?.ultimo ?? null,
        };
      }
    }

    await deps.repoPerfiles.guardarAspecto(
      usuarioId,
      {
        ...(escudo !== undefined ? { escudo } : {}),
        ...(celebracion !== undefined ? { celebracion } : {}),
        ...(modoIncidencias !== undefined ? { modoIncidencias } : {}),
        ...(dorso !== undefined ? { dorso } : {}),
        ...(marco !== undefined ? { marco } : {}),
        ...(cesped !== undefined ? { cesped } : {}),
        ...(nuevos ? { carruseles: nuevos } : {}),
        ...(sobreFavorito !== undefined ? { sobreFavorito } : {}),
        ...(sobreCarrusel !== undefined ? { sobreCarrusel } : {}),
        ...(sobresMarcados !== undefined ? { sobresMarcados: [...new Set(sobresMarcados)] } : {}),
        // Cambiar el carrusel o los marcados empieza una vuelta nueva.
        ...(sobreCarrusel !== undefined || sobresMarcados !== undefined ? { sobreBaraja: [] } : {}),
      },
      deps.reloj.ahora(),
    );
    return respuesta(deps, usuarioId, await leer(deps, usuarioId));
  });

  app.post('/api/perfil/aspecto/sobre-siguiente', { preHandler: requiereSesion }, async (req): Promise<RespuestaSobreSiguiente> => {
    if (req.usuario!.tipo !== 'registrado') return { diseno: SOBRE_ORIGINAL };
    const usuarioId = req.usuario!.id;
    return deps.db.transaction(async (tx) => {
      const { sobre } = await leer(deps, usuarioId, tx, true);
      // Cosmético personal (FR-013): no influye en el juego, así que basta un azar no reproducible.
      const { diseno, preferencias } = siguienteSobre(sobre, new Rng(semillaDesdeTexto(randomUUID())));
      if (preferencias !== sobre) {
        await deps.repoPerfiles.guardarAspecto(usuarioId, { sobreBaraja: preferencias.sobreBaraja, sobreUltimo: preferencias.sobreUltimo }, deps.reloj.ahora(), tx);
      }
      return { diseno };
    });
  });
}
