/**
 * Tienda (spec 006, contracts/http-api.md «Tienda»). Solo usuarios registrados; los pagos en euros son simulados.
 */
import { CuerpoCompra, CuerpoCompraModo, CuerpoCompraPase, CuerpoCompraSobre } from '@fbd/protocol';
import type { FastifyInstance } from 'fastify';
import type { z } from 'zod';
import type { Auth } from '../auth/auth';
import { crearHooksSesion } from '../auth/rutas';
import type { ServicioEconomia } from '../economia/servicio';
import { errores } from './errores';

function cuerpo<T extends z.ZodTypeAny>(esquema: T, valor: unknown): z.infer<T> {
  const r = esquema.safeParse(valor);
  if (!r.success) throw errores.validacion('CUERPO_INVALIDO', 'Falta un idCompra (UUID) válido o la moneda es desconocida');
  return r.data;
}

/** Rutas de la tienda y del pase premium (solo registrados). */
export function registrarRutasTienda(app: FastifyInstance, auth: Auth, economia: ServicioEconomia): void {
  const { soloRegistrados } = crearHooksSesion(auth);

  app.get('/api/tienda', { preHandler: soloRegistrados }, async (req) => economia.tienda(req.usuario!.id));

  // Pase premium (spec 013, FR-034 a FR-036): estado y compra, idempotente por `idCompra`.
  app.get('/api/premium', { preHandler: soloRegistrados }, async (req) => economia.premium(req.usuario!.id));
  app.post('/api/tienda/pase-premium', { preHandler: soloRegistrados }, async (req) => {
    const { idCompra, moneda } = cuerpo(CuerpoCompraPase, req.body);
    return economia.comprarPase(req.usuario!.id, moneda, idCompra);
  });

  // Spec 019, ronda 4: modos de juego que no vienen de serie (la Ruleta), con fragmentos o euros.
  app.get('/api/modos', { preHandler: soloRegistrados }, async (req) => ({ modos: [...(await economia.modosDe(req.usuario!.id))] }));
  app.post<{ Params: { id: string } }>('/api/tienda/modos/:id/comprar', { preHandler: soloRegistrados }, async (req) => {
    const { idCompra, moneda } = cuerpo(CuerpoCompraModo, req.body);
    return economia.comprarModo(req.usuario!.id, req.params.id, moneda, idCompra);
  });

  app.post('/api/tienda/sobre/comprar', { preHandler: soloRegistrados }, async (req) => {
    const { idCompra, moneda } = cuerpo(CuerpoCompraSobre, req.body);
    return economia.comprarSobre(req.usuario!.id, moneda, idCompra);
  });

  app.post<{ Params: { id: string } }>('/api/tienda/colecciones/:id/comprar', { preHandler: soloRegistrados }, async (req) =>
    economia.comprarColeccion(req.usuario!.id, req.params.id, cuerpo(CuerpoCompra, req.body).idCompra),
  );

  app.post<{ Params: { paquete: string } }>('/api/tienda/fragmentos/:paquete/comprar', { preHandler: soloRegistrados }, async (req) =>
    economia.comprarFragmentos(req.usuario!.id, req.params.paquete, cuerpo(CuerpoCompra, req.body).idCompra),
  );
}
