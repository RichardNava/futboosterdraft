/**
 * Servicio de economía (spec 006, R8, R10, R11, R13, R14; data-model §4.2): colección propia, colección activa,
 * fragmentos y compras. Todo se resuelve en el servidor y cada operación es una transacción.
 *
 * Concurrencia: cada operación bloquea primero la fila de saldo del usuario (`select … for update`), así que las
 * operaciones de un mismo usuario se ejecutan de una en una: dos desactivaciones no se saltan el mínimo, dos compras
 * no cobran dos veces y una compra repetida con el mismo `idCompra` encuentra la primera ya guardada.
 */
import {
  comprobarMinimoActivo,
  derivarSemilla,
  estadoMinimo,
  generarSobreTienda,
  NIVELES,
  PARAMETROS_ECONOMIA,
  parametrosActuales,
  recuentoPorDemarcacionYNivel,
  semillaDesdeTexto,
  valorDesfragmentar,
  type EstadoMinimo,
  type Jugador,
  type Nivel,
  type ParametrosEquilibrado,
  VENTA_CARTAS_CON_DINERO,
  nuevoFin,
  premiumActivo,
  type EstadoPremium as EstadoPremiumDominio,
  calcularRecompensas,
  type ParticipanteRecompensa,
  esModoDePago,
  MODOS_DE_PAGO,
  TIPOS_SOLO_EUROS,
  type ModoDePago,
} from '@fbd/domain';
import type {
  CartaPoseida,
  MotivoMovimiento,
  ProductoColeccion,
  ResumenCompra,
  RespuestaColeccion,
  RespuestaCompraCosmetico,
  RespuestaMovimientos,
  RespuestaTienda,
  EstadoPremium,
  RespuestaCompraPase,
  RespuestaEntregaFragmentos,
  RespuestaCompraModo,
} from '@fbd/protocol';
import { and, asc, desc, eq, gt, lt, sql } from 'drizzle-orm';
import { anotarRegistro, conRegistro, type Actor } from '../admin/registro';
import { errores } from '../http/errores';
import type { BaseDatos } from '../persistencia/db';
import {
  cartasUsuario,
  colecciones,
  coleccionesUsuario,
  compras,
  cosmeticosUsuario,
  modosUsuario,
  movimientosFragmentos,
  partidas,
  pasesPremium,
  recompensasTorneo,
  registroAdmin,
  saldosFragmentos,
  usuarios,
  type ResultadoCompraGuardado,
} from '../persistencia/esquema/index';
import { COLECCION_CORE, type Catalogo } from '../persistencia/repos/catalogo';
import type { RepoCosmeticos } from '../persistencia/repos/cosmeticos';
import type { ServicioAjustes } from '../ajustes/servicio';

type Tx = Parameters<Parameters<BaseDatos['transaction']>[0]>[0];
type Ejecutor = BaseDatos | Tx;
type FilaCarta = typeof cartasUsuario.$inferSelect;
type Moneda = 'eur' | 'fragmentos';

const MENSAJE_SOBRE_NO_DISPONIBLE = 'Ya tienes casi todas las cartas de las expansiones: quedan menos de 8 por conseguir';

/** Texto del historial para cada movimiento (FR-018). */
function descripcion(motivo: MotivoMovimiento, nombreCarta: string | undefined): string {
  switch (motivo) {
    case 'recompensa_torneo':
      return 'Recompensa de torneo';
    case 'desfragmentacion':
      return `Carta desfragmentada: ${nombreCarta ?? '—'}`;
    case 'duplicado':
      return `Carta repetida: ${nombreCarta ?? '—'}`;
    case 'compra_fragmentos':
      return 'Compra de fragmentos';
    case 'compra_sobre':
      return 'Compra de un sobre';
    case 'compra_coleccion':
      return 'Compra de una expansión';
    case 'compra_cosmetico':
      return 'Compra de un cosmético';
    case 'nivel_rareza':
      return 'Nivel de rareza';
    case 'devolucion_nivel_rareza':
      return 'Devolución del nivel de rareza';
    case 'compra_pase_premium':
      return 'Pase premium';
    case 'entrega_betatester':
      return 'Entrega para betatesters';
    case 'apuesta_retenida':
      return 'Apuesta de torneo';
    case 'apuesta_devuelta':
      return 'Apuesta devuelta';
    case 'bote':
      return 'Bote de torneo';
    case 'compra_modo':
      return 'Compra de un modo de juego';
  }
}

type TipoProducto = 'coleccion' | 'sobre' | 'fragmentos' | 'cosmetico' | 'pack_cosmeticos' | 'pase_premium' | 'modo';
type MotivoCargo = 'compra_sobre' | 'compra_coleccion' | 'compra_cosmetico' | 'compra_pase_premium' | 'nivel_rareza' | 'apuesta_retenida' | 'compra_modo';

/** Un humano que cobra recompensa: su participante, su cuenta y las cuentas de los rivales que cuentan como humanos. */
export interface EntradaPagoTorneo {
  participantes: readonly ParticipanteRecompensa[];
  /** Cuenta de cada participante humano (o de quien drafteó el equipo, en una copia; R11). */
  cuentas: ReadonlyMap<string, string>;
}
/** `ResumenCompra` más los cosméticos entregados, que solo devuelven las compras de cosméticos. */
type ResumenCompraInterno = ResumenCompra & { cosmeticos: string[] };

/** Colección, fragmentos, tienda y pase premium de cada usuario. */
export class ServicioEconomia {
  constructor(
    private readonly db: BaseDatos,
    private readonly catalogoBase: Catalogo,
    private readonly cosmeticos: RepoCosmeticos,
    private readonly ajustes: ServicioAjustes,
    private readonly parametros: ParametrosEquilibrado = parametrosActuales(),
    private readonly ahora: () => number = Date.now,
    /** Spec 017 (FR-028): falso en producción hasta que haya una pasarela de pago real. */
    readonly pagoSimulado: boolean = true,
  ) {}

  /** Cartas con la identidad del ajuste vigente (spec 011, R12): colección, tienda e historial. */
  private get catalogo(): Catalogo {
    return this.catalogoBase.conIdentidad(this.ajustes.actual());
  }

  // ---------- Colección ----------

  /** Inserta las cartas de Core que falten y el saldo a 0 (R8). Idempotente. */
  async asegurarColeccion(usuarioId: string, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.execute(sql`
      insert into cartas_usuario (usuario_id, jugador_id, via)
      select ${usuarioId}, jugador_id, 'registro' from colecciones_cartas where coleccion_id = ${COLECCION_CORE}
      on conflict do nothing`);
    await ejecutor.insert(saldosFragmentos).values({ usuarioId }).onConflictDoNothing();
  }

  /** Saldo de fragmentos para la barra de navegación. */
  async leerSaldo(usuarioId: string): Promise<{ saldo: number }> {
    return { saldo: await this.saldo(this.db, usuarioId) };
  }

  /** Colección del usuario con sus colecciones, saldo y el mínimo de activas. */
  async leerColeccion(usuarioId: string): Promise<RespuestaColeccion> {
    await this.asegurarColeccion(usuarioId);
    const filas = await this.cartas(this.db, usuarioId);
    const lista = await this.db.select().from(colecciones).orderBy(asc(colecciones.orden));
    return {
      cartas: filas.map((f) => this.cartaPoseida(f)),
      colecciones: lista.map((c) => ({ id: c.id, nombre: c.nombre, tipo: c.tipo })),
      minimo: this.minimo(filas),
      saldo: await this.saldo(this.db, usuarioId),
    };
  }

  /** Ids de las cartas activas, para la foto del pool de una partida (R12). Exige el mínimo. */
  async poolActivo(usuarioId: string): Promise<number[]> {
    await this.asegurarColeccion(usuarioId);
    const filas = await this.cartas(this.db, usuarioId);
    const minimo = this.minimo(filas);
    const incumplida = minimo.incumplidas[0];
    if (incumplida) throw errores.regla('MINIMO_ACTIVO', this.textoMinimo(incumplida), { ...incumplida });
    return filas.filter((f) => f.activa).map((f) => f.jugadorId);
  }

  /** Activa o desactiva una carta respetando el mínimo de activas. */
  async cambiarActiva(usuarioId: string, jugadorId: number, activa: boolean): Promise<{ carta: CartaPoseida; minimo: EstadoMinimo }> {
    await this.asegurarColeccion(usuarioId);
    return this.db.transaction(async (tx) => {
      await this.bloquear(tx, usuarioId);
      const filas = await this.cartas(tx, usuarioId);
      const fila = filas.find((f) => f.jugadorId === jugadorId);
      if (!fila) throw errores.noEncontrado('CARTA_NO_POSEIDA', 'No tienes esa carta');
      if (fila.activa === activa) return { carta: this.cartaPoseida(fila), minimo: this.minimo(filas) };
      if (!activa) this.exigirMinimo(filas, jugadorId);
      fila.activa = activa;
      await tx.update(cartasUsuario).set({ activa }).where(and(eq(cartasUsuario.usuarioId, usuarioId), eq(cartasUsuario.jugadorId, jugadorId)));
      return { carta: this.cartaPoseida(fila), minimo: this.minimo(filas) };
    });
  }

  /** Convierte una carta en fragmentos respetando el mínimo de activas. */
  async desfragmentar(usuarioId: string, jugadorId: number): Promise<{ fragmentos: number; saldo: number; minimo: EstadoMinimo }> {
    await this.asegurarColeccion(usuarioId);
    return this.db.transaction(async (tx) => {
      await this.bloquear(tx, usuarioId);
      const filas = await this.cartas(tx, usuarioId);
      const fila = filas.find((f) => f.jugadorId === jugadorId);
      if (fila && this.catalogo.esCore(jugadorId)) throw errores.regla('CARTA_CORE', 'Las cartas de Core no se pueden desfragmentar');
      if (fila?.activa) this.exigirMinimo(filas, jugadorId);
      const borradas = await tx
        .delete(cartasUsuario)
        .where(and(eq(cartasUsuario.usuarioId, usuarioId), eq(cartasUsuario.jugadorId, jugadorId)))
        .returning({ id: cartasUsuario.jugadorId });
      if (!borradas.length) throw errores.noEncontrado('CARTA_NO_POSEIDA', 'No tienes esa carta');
      const fragmentos = valorDesfragmentar(this.catalogo.jugador(jugadorId).nivel);
      const saldo = await this.sumar(tx, usuarioId, fragmentos, 'desfragmentacion', String(jugadorId));
      return { fragmentos, saldo, minimo: this.minimo(filas.filter((f) => f.jugadorId !== jugadorId)) };
    });
  }

  // ---------- Fragmentos ----------

  /** +`cantidad` al campeón registrado de un torneo; una sola vez por partida (R10, R14). Los invitados no reciben nada. */
  async recompensarTorneo(usuarioId: string, partidaId: string, cantidad: number): Promise<boolean> {
    const usuario = (await this.db.select({ invitado: usuarios.isAnonymous }).from(usuarios).where(eq(usuarios.id, usuarioId)))[0];
    if (!usuario || usuario.invitado) return false;
    return this.db.transaction(async (tx) => {
      await tx.insert(saldosFragmentos).values({ usuarioId }).onConflictDoNothing();
      const insertado = await tx
        .insert(movimientosFragmentos)
        .values({ usuarioId, importe: cantidad, motivo: 'recompensa_torneo', referencia: partidaId })
        .onConflictDoNothing()
        .returning({ id: movimientosFragmentos.id });
      if (!insertado.length) return false;
      await tx
        .update(saldosFragmentos)
        .set({ saldo: sql`${saldosFragmentos.saldo} + ${cantidad}`, actualizadoEn: new Date() })
        .where(eq(saldosFragmentos.usuarioId, usuarioId));
      return true;
    });
  }

  /**
   * Entrega a un betatester (spec 017, FR-050a, R20): una sola vez por `idEntrega`. El bloqueo del saldo serializa las
   * repeticiones a la misma cuenta, y el índice único cubre el mismo id usado a la vez para dos cuentas.
   */
  async entregarBetatester(actor: Actor, usuarioId: string, idEntrega: string, cantidad: number, motivo: string): Promise<RespuestaEntregaFragmentos> {
    const base = { actor, accion: 'fragmentos.entregar', objetoTipo: 'cuenta', objetoId: usuarioId, motivo } as const;
    return conRegistro(this.db, base, async (tx) => {
      const [cuenta] = await tx.select({ invitado: usuarios.isAnonymous }).from(usuarios).where(eq(usuarios.id, usuarioId));
      if (!cuenta) throw errores.noEncontrado('CUENTA_NO_ENCONTRADA', 'No existe esa cuenta');
      if (cuenta.invitado) throw errores.regla('NO_BETATESTER', 'Esta cuenta no tiene el rol betatester');
      await this.asegurarColeccion(usuarioId, tx);
      await this.bloquear(tx, usuarioId);
      const [previa] = await tx
        .select({ usuarioId: movimientosFragmentos.usuarioId, importe: movimientosFragmentos.importe })
        .from(movimientosFragmentos)
        .where(and(eq(movimientosFragmentos.motivo, 'entrega_betatester'), eq(movimientosFragmentos.referencia, idEntrega)));
      if (previa) {
        if (previa.usuarioId !== usuarioId || previa.importe !== cantidad) throw errores.conflicto('ID_ENTREGA_REUTILIZADO', 'Ese idEntrega ya se usó para otra entrega');
        // El resultado original está en el registro, escrito en la transacción de la entrega (contracts/http-admin.md).
        const [original] = await tx
          .select({ valor: registroAdmin.valorNuevo })
          .from(registroAdmin)
          .where(and(eq(registroAdmin.accion, 'fragmentos.entregar'), eq(registroAdmin.objetoTipo, 'cuenta'), eq(registroAdmin.objetoId, usuarioId), eq(registroAdmin.resultado, 'ok'), sql`${registroAdmin.valorNuevo}->>'idEntrega' = ${idEntrega}`))
          .limit(1);
        return { idEntrega, cantidad, saldo: (original!.valor as { saldo: number }).saldo };
      }
      // Relee el rol con la fila bloqueada: un cambio de rol simultáneo espera a esta entrega.
      const [actual] = await tx.select({ rol: usuarios.rol }).from(usuarios).where(eq(usuarios.id, usuarioId)).for('share');
      if (actual?.rol !== 'betatester') throw errores.regla('NO_BETATESTER', 'Esta cuenta no tiene el rol betatester');
      const anterior = await this.saldo(tx, usuarioId);
      let saldo: number;
      try {
        saldo = await this.sumar(tx, usuarioId, cantidad, 'entrega_betatester', idEntrega);
      } catch (e) {
        const causa = ((e as { cause?: unknown })?.cause ?? e) as { code?: string; constraint?: string };
        if (causa.code === '23505' && causa.constraint === 'movimientos_entrega_betatester_uq') throw errores.conflicto('ID_ENTREGA_REUTILIZADO', 'Ese idEntrega ya se usó para otra entrega');
        throw e;
      }
      await anotarRegistro(tx, { ...base, valorAnterior: { saldo: anterior }, valorNuevo: { saldo, cantidad, idEntrega }, resultado: 'ok' });
      return { idEntrega, cantidad, saldo };
    });
  }

  /**
   * Recompensas de un torneo terminado (spec 019, R7; FR-020 a FR-026): una transacción por cuenta con el saldo bloqueado.
   * Por cada humano que cobra: los rivales humanos que ya contaron 3 veces en 24 h cuentan como `rivalDegradadoA`
   * (FR-025), el tope diario se calcula con la suma de `recompensas_torneo` de las últimas 24 h (que no incluye apuestas
   * ni el saldo de pruebas) y la fila de `recompensas_torneo` y el movimiento van juntos. Idempotente por (partida, cuenta).
   */
  async pagarRecompensasTorneo(partidaId: string, entrada: EntradaPagoTorneo): Promise<void> {
    const p = PARAMETROS_ECONOMIA.recompensa;
    const ahora = this.ahora();
    const desde = new Date(ahora - p.ventanaHoras * 3600_000);
    for (const yo of entrada.participantes) {
      const usuarioId = entrada.cuentas.get(yo.id);
      if (!yo.cobra || !usuarioId) continue;
      await this.db.transaction(async (tx) => {
        await this.bloquearSaldo(tx, usuarioId);
        const [ya] = await tx
          .select({ u: recompensasTorneo.usuarioId })
          .from(recompensasTorneo)
          .where(and(eq(recompensasTorneo.partidaId, partidaId), eq(recompensasTorneo.usuarioId, usuarioId)));
        if (ya) return;
        const previas = await tx
          .select({ fragmentos: recompensasTorneo.fragmentos, rivales: recompensasTorneo.rivalesHumanos })
          .from(recompensasTorneo)
          .where(and(eq(recompensasTorneo.usuarioId, usuarioId), gt(recompensasTorneo.creadaEn, desde)));
        const veces = new Map<string, number>();
        for (const f of previas) for (const r of f.rivales) veces.set(r, (veces.get(r) ?? 0) + 1);
        const degradados = entrada.participantes
          .filter((o) => o.id !== yo.id && o.rival === 'humano' && (veces.get(entrada.cuentas.get(o.id) ?? '') ?? 0) >= p.maxTorneosMismoRival)
          .map((o) => o.id);
        const mia = calcularRecompensas({ participantes: entrada.participantes, degradados: { [yo.id]: degradados } }, p).find((r) => r.id === yo.id);
        if (!mia) return;
        const cobrado = previas.reduce((s, f) => s + f.fragmentos, 0);
        const fragmentos = Math.min(mia.fragmentos, Math.max(0, p.topeDiario - cobrado));
        await tx.insert(recompensasTorneo).values({
          partidaId,
          usuarioId,
          puesto: mia.puesto,
          fragmentos,
          desglose: { ...mia.desglose, topeDiario: fragmentos < mia.fragmentos },
          rivalesHumanos: mia.rivalesHumanos.map((id) => entrada.cuentas.get(id)!).filter(Boolean),
          versionEconomia: p.version,
          creadaEn: new Date(ahora),
        });
        if (fragmentos > 0) await this.sumar(tx, usuarioId, fragmentos, 'recompensa_torneo', partidaId);
      });
    }
  }

  /** Recompensa de un torneo para la cuenta (`GET /api/partidas/:id/recompensa`), o null si no cobró. */
  async recompensaTorneoDe(usuarioId: string, partidaId: string): Promise<(typeof recompensasTorneo.$inferSelect & { bote: number }) | null> {
    const [fila] = await this.db
      .select()
      .from(recompensasTorneo)
      .where(and(eq(recompensasTorneo.partidaId, partidaId), eq(recompensasTorneo.usuarioId, usuarioId)));
    const [bote] = await this.db
      .select({ importe: movimientosFragmentos.importe })
      .from(movimientosFragmentos)
      .where(and(eq(movimientosFragmentos.usuarioId, usuarioId), eq(movimientosFragmentos.motivo, 'bote'), eq(movimientosFragmentos.referencia, partidaId)));
    if (!fila && !bote) return null;
    return {
      ...(fila ?? {
        partidaId,
        usuarioId,
        puesto: 'participa' as const,
        fragmentos: 0,
        desglose: { base: 0, porRival: { amateur: { cuantos: 0, valor: 0 }, intermedio: { cuantos: 0, valor: 0 }, avanzado: { cuantos: 0, valor: 0 }, pro: { cuantos: 0, valor: 0 }, humano: { cuantos: 0, valor: 0 } }, topeTorneo: false, topeDiario: false, porcentaje: null },
        rivalesHumanos: [],
        versionEconomia: PARAMETROS_ECONOMIA.recompensa.version,
        creadaEn: new Date(this.ahora()),
      }),
      bote: bote?.importe ?? 0,
    };
  }

  // ---------- Apuestas (spec 019, R8) ----------

  /** Retiene la apuesta en la transacción del alta (FR-031); `422 SALDO_INSUFICIENTE` si no alcanza. */
  async retenerApuesta(tx: Tx, usuarioId: string, participanteId: string, importe: number): Promise<void> {
    await this.bloquearSaldo(tx, usuarioId);
    await this.cobrar(tx, usuarioId, importe, participanteId, 'apuesta_retenida');
  }

  /** Devuelve la apuesta retenida de un participante, una sola vez (índice único por participante). */
  async devolverApuesta(tx: Tx, usuarioId: string, participanteId: string, importe: number): Promise<boolean> {
    await this.asegurarColeccion(usuarioId, tx);
    const nuevo = await tx
      .insert(movimientosFragmentos)
      .values({ usuarioId, importe, motivo: 'apuesta_devuelta', referencia: participanteId })
      .onConflictDoNothing()
      .returning({ id: movimientosFragmentos.id });
    if (!nuevo.length) return false;
    await tx.update(saldosFragmentos).set({ saldo: sql`${saldosFragmentos.saldo} + ${importe}`, actualizadoEn: new Date() }).where(eq(saldosFragmentos.usuarioId, usuarioId));
    return true;
  }

  /** Paga el bote de un torneo (FR-033), una sola vez por cuenta y partida. */
  async pagarBote(tx: Tx, partidaId: string, reparto: ReadonlyMap<string, number>): Promise<void> {
    for (const [usuarioId, importe] of reparto) {
      if (importe <= 0) continue;
      await this.asegurarColeccion(usuarioId, tx);
      const nuevo = await tx
        .insert(movimientosFragmentos)
        .values({ usuarioId, importe, motivo: 'bote', referencia: partidaId })
        .onConflictDoNothing()
        .returning({ id: movimientosFragmentos.id });
      if (!nuevo.length) continue;
      await tx.update(saldosFragmentos).set({ saldo: sql`${saldosFragmentos.saldo} + ${importe}`, actualizadoEn: new Date() }).where(eq(saldosFragmentos.usuarioId, usuarioId));
    }
  }

  /** Fragmentos recibidos por ganar el torneo, o `null`. */
  async recompensaDe(usuarioId: string, partidaId: string): Promise<number | null> {
    const fila = await this.db
      .select({ importe: movimientosFragmentos.importe })
      .from(movimientosFragmentos)
      .where(
        and(
          eq(movimientosFragmentos.usuarioId, usuarioId),
          eq(movimientosFragmentos.motivo, 'recompensa_torneo'),
          eq(movimientosFragmentos.referencia, partidaId),
        ),
      );
    return fila[0]?.importe ?? null;
  }

  /**
   * Historial del más reciente al más antiguo (FR-018).
   * shortcut: los movimientos de una misma transacción comparten `creado_en`, y la página siguiente (`antes`) puede
   * saltarse alguno si el límite cae en medio de un grupo; paginar por (`creado_en`, `id`) si llega a importar.
   */
  async movimientos(usuarioId: string, antes: Date | undefined, limite: number): Promise<RespuestaMovimientos> {
    await this.asegurarColeccion(usuarioId);
    const filas = await this.db
      .select()
      .from(movimientosFragmentos)
      .where(and(eq(movimientosFragmentos.usuarioId, usuarioId), antes ? lt(movimientosFragmentos.creadoEn, antes) : undefined))
      .orderBy(desc(movimientosFragmentos.creadoEn), desc(movimientosFragmentos.id))
      .limit(limite);
    const nombre = (ref: string) => {
      const id = Number(ref);
      return Number.isInteger(id) && id > 0 ? this.catalogo.resumen(id).nombreCarta : undefined;
    };
    return {
      saldo: await this.saldo(this.db, usuarioId),
      movimientos: filas.map((f) => ({
        id: f.id,
        importe: f.importe,
        motivo: f.motivo,
        referencia: f.referencia,
        descripcion: descripcion(f.motivo, f.motivo === 'desfragmentacion' || f.motivo === 'duplicado' ? nombre(f.referencia) : undefined),
        creadoEn: f.creadoEn.toISOString(),
      })),
    };
  }

  // ---------- Tienda ----------

  /** Escaparate de la tienda para el usuario, con su saldo. */
  async tienda(usuarioId: string): Promise<RespuestaTienda> {
    await this.asegurarColeccion(usuarioId);
    const poseidas = new Set((await this.cartas(this.db, usuarioId)).map((f) => f.jugadorId));
    const saldo = await this.saldo(this.db, usuarioId);
    const compradas = new Set(
      (await this.db.select({ id: coleccionesUsuario.coleccionId }).from(coleccionesUsuario).where(eq(coleccionesUsuario.usuarioId, usuarioId))).map(
        (f) => f.id,
      ),
    );
    const restantes = (await this.cartasDePago()).filter((id) => !poseidas.has(id)).length;
    const sobres = await this.cosmeticos.poseidos(usuarioId);
    const p = PARAMETROS_ECONOMIA;
    return {
      saldo,
      colecciones: (await this.coleccionesDePago()).map((c) => this.productoColeccion(c, poseidas, compradas.has(c.id), sobres)),
      sobre: {
        precioFragmentos: p.precioSobreFragmentos,
        precioCentimos: p.precioSobreCentimos,
        disponible: restantes >= 8,
        ...(restantes < 8 ? { motivoNoDisponible: MENSAJE_SOBRE_NO_DISPONIBLE } : {}),
        ...(saldo < p.precioSobreFragmentos ? { faltan: p.precioSobreFragmentos - saldo } : {}),
      },
      paquetes: p.paquetesFragmentos.map((x) => ({ id: x.id, fragmentos: x.fragmentos, precioCentimos: x.centimos })),
      pagoEuros: this.pagoSimulado,
      pasePremium: await this.productoPase(usuarioId),
      modos: await this.productosModo(usuarioId),
    };
  }

  /** Compra un sobre de cartas con fragmentos (idempotente por `idCompra`). */
  async comprarSobre(usuarioId: string, moneda: Moneda, idCompra: string): Promise<ResumenCompra> {
    if (moneda === 'eur' && !VENTA_CARTAS_CON_DINERO) throw errores.regla('MONEDA_NO_ADMITIDA', 'Los sobres de cartas solo se pagan con fragmentos');
    const importe = PARAMETROS_ECONOMIA.precioSobreFragmentos;
    return this.comprar(usuarioId, idCompra, { tipo: 'sobre', id: 'sobre', moneda: 'fragmentos', importe }, async (tx) => {
      const poseidas = new Set((await this.cartas(tx, usuarioId)).map((f) => f.jugadorId));
      const disponibles = (await this.cartasDePago()).filter((id) => !poseidas.has(id)).map((id) => this.catalogo.jugador(id));
      if (disponibles.length < 8) throw errores.conflicto('SOBRE_NO_DISPONIBLE', MENSAJE_SOBRE_NO_DISPONIBLE, { restantes: disponibles.length });
      await this.cobrar(tx, usuarioId, importe, idCompra, 'compra_sobre');
      const cartas = generarSobreTienda(disponibles, derivarSemilla(semillaDesdeTexto(idCompra), 'sobre-tienda'), this.parametros);
      await tx.insert(cartasUsuario).values(cartas.map((jugadorId) => ({ usuarioId, jugadorId, via: 'sobre' as const })));
      return { cartas, fragmentos: 0, duplicados: [] };
    });
  }

  /** Compra una colección de pago (idempotente por `idCompra`). */
  async comprarColeccion(usuarioId: string, coleccionId: string, idCompra: string): Promise<ResumenCompra> {
    const coleccion = (await this.coleccionesDePago()).find((c) => c.id === coleccionId);
    if (!coleccion) throw errores.noEncontrado('PRODUCTO_NO_ENCONTRADO', `No existe la colección ${coleccionId}`);
    // Spec 011, FR-002: las colecciones se pagan con fragmentos mientras no haya licencia de imagen.
    const producto = { tipo: 'coleccion' as const, id: coleccionId, moneda: 'fragmentos' as const, importe: coleccion.precioFragmentos! };
    return this.comprar(usuarioId, idCompra, producto, async (tx) => {
      const comprada = await tx
        .select()
        .from(coleccionesUsuario)
        .where(and(eq(coleccionesUsuario.usuarioId, usuarioId), eq(coleccionesUsuario.coleccionId, coleccionId)));
      if (comprada.length) throw errores.conflicto('COLECCION_ADQUIRIDA', 'Ya tienes esta colección');
      await this.cobrar(tx, usuarioId, producto.importe, idCompra, 'compra_coleccion');
      await tx.insert(coleccionesUsuario).values({ usuarioId, coleccionId, compraId: idCompra });
      const poseidas = new Set((await this.cartas(tx, usuarioId)).map((f) => f.jugadorId));
      const ids = this.catalogo.cartasDe(coleccionId);
      const nuevas = ids.filter((id) => !poseidas.has(id));
      if (nuevas.length) await tx.insert(cartasUsuario).values(nuevas.map((jugadorId) => ({ usuarioId, jugadorId, via: 'coleccion' as const })));
      const duplicados = ids.filter((id) => poseidas.has(id)).map((id) => ({ id, fragmentos: valorDesfragmentar(this.catalogo.jugador(id).nivel) }));
      for (const d of duplicados) await this.sumar(tx, usuarioId, d.fragmentos, 'duplicado', String(d.id));
      // Spec 016 (FR-025, US3-4): el sobre de regalo, en la misma transacción; si ya se tenía, se conserva.
      const regalo = coleccion.sobreRegalo;
      if (regalo) await tx.insert(cosmeticosUsuario).values({ usuarioId, cosmeticoId: regalo, compraId: idCompra }).onConflictDoNothing();
      return { cartas: nuevas, cosmeticos: regalo ? [regalo] : [], fragmentos: duplicados.reduce((a, d) => a + d.fragmentos, 0), duplicados };
    });
  }

  /** Sobre de regalo → colección que lo regala (spec 016, `regaloDe` de `GET /api/cosmeticos`). */
  async regalos(): Promise<Map<string, { id: string; nombre: string }>> {
    return new Map(
      (await this.coleccionesDePago()).flatMap((c) => (c.sobreRegalo ? [[c.sobreRegalo, { id: c.id, nombre: c.nombre }] as const] : [])),
    );
  }

  /** Compra un paquete de fragmentos (pago de prueba, idempotente por `idCompra`). */
  async comprarFragmentos(usuarioId: string, paqueteId: string, idCompra: string): Promise<ResumenCompra> {
    const paquete = PARAMETROS_ECONOMIA.paquetesFragmentos.find((x) => x.id === paqueteId);
    // Spec 011, FR-002: los paquetes de fragmentos se retiraron; 410 para que un cliente antiguo vea un error claro.
    if (!paquete) throw errores.retirado('PRODUCTO_RETIRADO', 'Los fragmentos ya no se venden: se consiguen jugando');
    return this.comprar(usuarioId, idCompra, { tipo: 'fragmentos', id: paqueteId, moneda: 'eur', importe: paquete.centimos }, async (tx) => {
      await this.sumar(tx, usuarioId, paquete.fragmentos, 'compra_fragmentos', idCompra);
      return { cartas: [], fragmentos: paquete.fragmentos, duplicados: [] };
    });
  }

  // ---------- Cosméticos (spec 011, research R10) ----------

  /** Compra un cosmético con fragmentos o euros (idempotente por `idCompra`). */
  async comprarCosmetico(usuarioId: string, cosmeticoId: string, moneda: Moneda, idCompra: string): Promise<RespuestaCompraCosmetico> {
    const c = this.cosmeticos.cosmetico(cosmeticoId);
    if (!c || !c.activo) throw errores.noEncontrado('PRODUCTO_NO_ENCONTRADO', `No existe el cosmético ${cosmeticoId}`);
    if (c.gratuito) throw errores.regla('COSMETICO_GRATUITO', 'Este cosmético es gratuito: ya lo tienes');
    // Spec 019, ronda 4: los dorsos solo se venden en euros.
    if (moneda === 'fragmentos' && TIPOS_SOLO_EUROS.has(c.tipo)) throw errores.regla('MONEDA_NO_ADMITIDA', 'Los dorsos solo se compran con euros');
    const importe = moneda === 'eur' ? c.precioCentimos! : c.precioFragmentos!;
    const r = await this.comprar(usuarioId, idCompra, { tipo: 'cosmetico', id: c.id, moneda, importe }, async (tx) => {
      if ((await this.cosmeticos.poseidos(usuarioId, tx)).has(c.id)) throw errores.conflicto('COSMETICO_POSEIDO', 'Ya tienes este cosmético');
      if (c.vendible === false) throw errores.regla('COSMETICO_NO_VENDIBLE', 'Este sobre solo se consigue con su expansión');
      if (moneda === 'fragmentos') await this.cobrar(tx, usuarioId, importe, idCompra, 'compra_cosmetico');
      await tx.insert(cosmeticosUsuario).values({ usuarioId, cosmeticoId: c.id, compraId: idCompra });
      return { cartas: [], fragmentos: 0, duplicados: [], cosmeticos: [c.id] };
    });
    return { idCompra, cosmeticos: r.cosmeticos, saldo: r.saldo };
  }

  /** Los packs solo se pagan con euros y solo si no se tiene ninguno de sus cosméticos (research R10). */
  async comprarPack(usuarioId: string, packId: string, idCompra: string): Promise<RespuestaCompraCosmetico> {
    const pack = this.cosmeticos.pack(packId);
    if (!pack || !pack.activo) throw errores.noEncontrado('PRODUCTO_NO_ENCONTRADO', `No existe el pack ${packId}`);
    const r = await this.comprar(usuarioId, idCompra, { tipo: 'pack_cosmeticos', id: pack.id, moneda: 'eur', importe: pack.precioCentimos }, async (tx) => {
      const tengo = await this.cosmeticos.poseidos(usuarioId, tx);
      const poseidos = pack.cosmeticos.filter((id) => tengo.has(id));
      if (poseidos.length) throw errores.conflicto('PACK_CON_POSEIDOS', 'Ya tienes alguno: cómpralos sueltos', { poseidos });
      await tx.insert(cosmeticosUsuario).values(pack.cosmeticos.map((cosmeticoId) => ({ usuarioId, cosmeticoId, compraId: idCompra })));
      return { cartas: [], fragmentos: 0, duplicados: [], cosmeticos: [...pack.cosmeticos] };
    });
    return { idCompra, cosmeticos: r.cosmeticos, saldo: r.saldo };
  }

  // ---------- Pase premium y nivel de rareza (spec 013) ----------

  /** Estado del pase (FR-036); sin fila, nunca comprado ni de cortesía. */
  async estadoPremium(usuarioId: string, ejecutor: Ejecutor = this.db): Promise<EstadoPremiumDominio> {
    const [fila] = await ejecutor.select().from(pasesPremium).where(eq(pasesPremium.usuarioId, usuarioId));
    return { fin: fila?.fin?.getTime() ?? null, cortesia: fila?.cortesia ?? false };
  }

  /** Estado del pase premium del usuario. */
  async premium(usuarioId: string, ejecutor: Ejecutor = this.db): Promise<EstadoPremium> {
    const e = await this.estadoPremium(usuarioId, ejecutor);
    return { activo: premiumActivo(e, this.ahora()), cortesia: e.cortesia, fin: e.fin === null ? null : new Date(e.fin).toISOString() };
  }

  /** Compra del pase (FR-034): idempotente por `idCompra`; con el pase activo suma los días a su fin. */
  async comprarPase(usuarioId: string, moneda: Moneda, idCompra: string): Promise<RespuestaCompraPase> {
    const { pasePremium } = PARAMETROS_ECONOMIA;
    const importe = moneda === 'eur' ? pasePremium.centimos : pasePremium.fragmentos;
    const r = await this.comprar(usuarioId, idCompra, { tipo: 'pase_premium', id: 'pase-30', moneda, importe }, async (tx) => {
      if (moneda === 'fragmentos') await this.cobrar(tx, usuarioId, importe, idCompra, 'compra_pase_premium');
      const ahora = new Date(this.ahora());
      const fin = new Date(nuevoFin(await this.estadoPremium(usuarioId, tx), ahora.getTime(), pasePremium.dias));
      await tx
        .insert(pasesPremium)
        .values({ usuarioId, fin, actualizadoEn: ahora })
        .onConflictDoUpdate({ target: pasesPremium.usuarioId, set: { fin, actualizadoEn: ahora } });
      return { cartas: [], fragmentos: 0, duplicados: [] };
    });
    return { idCompra, saldo: r.saldo, premium: await this.premium(usuarioId) };
  }

  // ---------- Modos de juego de pago (spec 019, ronda 4) ----------

  /** Modos de pago que tiene la cuenta. */
  async modosDe(usuarioId: string, ejecutor: Ejecutor = this.db): Promise<Set<ModoDePago>> {
    const filas = await ejecutor.select({ modo: modosUsuario.modo }).from(modosUsuario).where(eq(modosUsuario.usuarioId, usuarioId));
    return new Set(filas.map((f) => f.modo));
  }

  /** Compra un modo de juego para siempre, con fragmentos o euros (idempotente por `idCompra`). */
  async comprarModo(usuarioId: string, modo: string, moneda: Moneda, idCompra: string): Promise<RespuestaCompraModo> {
    if (!esModoDePago(modo)) throw errores.noEncontrado('PRODUCTO_NO_ENCONTRADO', `No existe el modo ${modo}`);
    const precio = PARAMETROS_ECONOMIA.modosDePago[modo];
    const importe = moneda === 'eur' ? precio.centimos : precio.fragmentos;
    const r = await this.comprar(usuarioId, idCompra, { tipo: 'modo', id: modo, moneda, importe }, async (tx) => {
      if ((await this.modosDe(usuarioId, tx)).has(modo)) throw errores.conflicto('MODO_ADQUIRIDO', 'Ya tienes este modo de juego');
      if (moneda === 'fragmentos') await this.cobrar(tx, usuarioId, importe, idCompra, 'compra_modo');
      await tx.insert(modosUsuario).values({ usuarioId, modo, compraId: idCompra });
      return { cartas: [], fragmentos: 0, duplicados: [] };
    });
    return { idCompra, saldo: r.saldo, modos: [...(await this.modosDe(usuarioId))] };
  }

  private async productosModo(usuarioId: string): Promise<RespuestaTienda['modos']> {
    const tengo = await this.modosDe(usuarioId);
    return MODOS_DE_PAGO.map((id) => ({
      id,
      precioFragmentos: PARAMETROS_ECONOMIA.modosDePago[id].fragmentos,
      precioCentimos: PARAMETROS_ECONOMIA.modosDePago[id].centimos,
      poseido: tengo.has(id),
    }));
  }

  private async productoPase(usuarioId: string): Promise<RespuestaTienda['pasePremium']> {
    const { pasePremium } = PARAMETROS_ECONOMIA;
    const e = await this.estadoPremium(usuarioId);
    return {
      precioFragmentos: pasePremium.fragmentos,
      precioCentimos: pasePremium.centimos,
      dias: pasePremium.dias,
      estado: e.fin || e.cortesia ? await this.premium(usuarioId) : null,
    };
  }

  /** Saldo actual (para la pantalla de crear partida). */
  async saldoDe(usuarioId: string): Promise<number> {
    await this.asegurarColeccion(usuarioId);
    return this.saldo(this.db, usuarioId);
  }

  /**
   * Dentro de la transacción que crea la partida (FR-033): bloquea el saldo del anfitrión hasta el final. Así un envío
   * repetido a la vez espera y encuentra la partida ya creada.
   */
  async bloquearSaldo(tx: Tx, usuarioId: string): Promise<number> {
    await this.asegurarColeccion(usuarioId, tx);
    await this.bloquear(tx, usuarioId);
    return this.saldo(tx, usuarioId);
  }

  /** Cobro del nivel de rareza (FR-033), con la partida como referencia; `422 SALDO_INSUFICIENTE` si no alcanza. */
  async cobrarRareza(tx: Tx, usuarioId: string, partidaId: string, precio: number): Promise<void> {
    await this.cobrar(tx, usuarioId, precio, partidaId, 'nivel_rareza');
  }

  /** Devuelve el cobro del nivel de una partida cancelada antes del draft, una sola vez (índice único). */
  async devolverCobroRareza(partidaId: string, ejecutor: Ejecutor = this.db): Promise<boolean> {
    return ejecutor.transaction(async (tx) => (await devolverCobroRarezaEn(tx, partidaId)) > 0);
  }

  // ---------- Ayudantes ----------

  /**
   * Compra idempotente por `idCompra` (R10). La fila de `compras` se inserta antes de entregar, en la misma
   * transacción, porque `colecciones_usuario` la referencia; su `resultado` se completa al final.
   */
  private async comprar(
    usuarioId: string,
    idCompra: string,
    producto: { tipo: TipoProducto; id: string; moneda: Moneda; importe: number },
    entregar: (tx: Tx) => Promise<ResultadoCompraGuardado>,
  ): Promise<ResumenCompraInterno> {
    await this.asegurarColeccion(usuarioId);
    return this.db.transaction(async (tx) => {
      await this.bloquear(tx, usuarioId);
      const previa = (await tx.select().from(compras).where(eq(compras.id, idCompra)))[0];
      if (previa) {
        if (previa.usuarioId !== usuarioId || previa.productoTipo !== producto.tipo || previa.productoId !== producto.id || previa.moneda !== producto.moneda) {
          throw errores.conflicto('ID_COMPRA_REUTILIZADO', 'Ese idCompra ya se usó para otra compra');
        }
        return this.resumen(tx, usuarioId, idCompra, previa.resultado);
      }
      if (producto.moneda === 'eur' && !this.pagoSimulado) throw errores.conflicto('PAGO_NO_DISPONIBLE', 'El pago con tarjeta aún no está disponible');
      await tx.insert(compras).values({
        id: idCompra,
        usuarioId,
        productoTipo: producto.tipo,
        productoId: producto.id,
        moneda: producto.moneda,
        importe: producto.importe,
        // FR-031: todos los pagos en euros son simulados en el MVP.
        simulada: true,
        estado: 'completada',
        resultado: { cartas: [], fragmentos: 0, duplicados: [] },
      });
      const resultado = await entregar(tx);
      await tx.update(compras).set({ resultado }).where(eq(compras.id, idCompra));
      return this.resumen(tx, usuarioId, idCompra, resultado);
    });
  }

  private async resumen(tx: Tx, usuarioId: string, idCompra: string, r: ResultadoCompraGuardado): Promise<ResumenCompraInterno> {
    return {
      idCompra,
      cosmeticos: r.cosmeticos ?? [],
      cartas: r.cartas.map((id) => this.catalogo.resumen(id)),
      fragmentos: r.fragmentos,
      duplicados: r.duplicados.map((d) => ({ ...d, nivel: this.catalogo.jugador(d.id).nivel, nombreCarta: this.catalogo.jugador(d.id).nombre_carta })),
      saldo: await this.saldo(tx, usuarioId),
    };
  }

  /** Serializa las operaciones del usuario (la fila de saldo existe tras `asegurarColeccion`). */
  private async bloquear(tx: Tx, usuarioId: string): Promise<void> {
    await tx.select({ u: saldosFragmentos.usuarioId }).from(saldosFragmentos).where(eq(saldosFragmentos.usuarioId, usuarioId)).for('update');
  }

  private async saldo(ejecutor: Ejecutor, usuarioId: string): Promise<number> {
    const fila = await ejecutor.select({ saldo: saldosFragmentos.saldo }).from(saldosFragmentos).where(eq(saldosFragmentos.usuarioId, usuarioId));
    return fila[0]?.saldo ?? 0;
  }

  /** Suma al saldo y anota el movimiento en la misma transacción (SC-006). */
  private async sumar(tx: Tx, usuarioId: string, importe: number, motivo: MotivoMovimiento, referencia: string): Promise<number> {
    const [fila] = await tx
      .update(saldosFragmentos)
      .set({ saldo: sql`${saldosFragmentos.saldo} + ${importe}`, actualizadoEn: new Date() })
      .where(eq(saldosFragmentos.usuarioId, usuarioId))
      .returning({ saldo: saldosFragmentos.saldo });
    await tx.insert(movimientosFragmentos).values({ usuarioId, importe, motivo, referencia });
    return fila!.saldo;
  }

  /** Cargo condicional: nunca deja el saldo en negativo (R10). */
  private async cobrar(tx: Tx, usuarioId: string, precio: number, idCompra: string, motivo: MotivoCargo): Promise<void> {
    const fila = await tx
      .update(saldosFragmentos)
      .set({ saldo: sql`${saldosFragmentos.saldo} - ${precio}`, actualizadoEn: new Date() })
      .where(and(eq(saldosFragmentos.usuarioId, usuarioId), sql`${saldosFragmentos.saldo} >= ${precio}`))
      .returning({ saldo: saldosFragmentos.saldo });
    if (!fila.length) {
      const saldo = await this.saldo(tx, usuarioId);
      throw errores.regla('SALDO_INSUFICIENTE', `Te faltan ${precio - saldo} fragmentos`, { saldo, precio, faltan: precio - saldo });
    }
    await tx.insert(movimientosFragmentos).values({ usuarioId, importe: -precio, motivo, referencia: idCompra });
  }

  private cartas(ejecutor: Ejecutor, usuarioId: string): Promise<FilaCarta[]> {
    return ejecutor.select().from(cartasUsuario).where(eq(cartasUsuario.usuarioId, usuarioId)).orderBy(asc(cartasUsuario.jugadorId));
  }

  private cartaPoseida(f: FilaCarta): CartaPoseida {
    const id = f.jugadorId;
    const esCore = this.catalogo.esCore(id);
    return {
      ...this.catalogo.resumen(id),
      activa: f.activa,
      via: f.via,
      obtenidaEn: f.obtenidaEn.toISOString(),
      colecciones: [...this.catalogo.coleccionesDe(id)],
      esCore,
      valorFragmentos: esCore ? null : valorDesfragmentar(this.catalogo.jugador(id).nivel),
      historia: this.catalogo.jugador(id).historia,
    };
  }

  private recuentoActivas(filas: readonly FilaCarta[]) {
    return recuentoPorDemarcacionYNivel(filas.filter((f) => f.activa).map((f) => this.catalogo.jugador(f.jugadorId)));
  }

  /** Mínimo por demarcación × nivel: el recuento de la propia Core, que siempre genera mesas de 8 (spec 008). */
  private minimosCore() {
    return recuentoPorDemarcacionYNivel(this.catalogo.cartasDe('core').map((id) => this.catalogo.jugador(id)));
  }

  private minimo(filas: readonly FilaCarta[]): EstadoMinimo {
    return estadoMinimo(this.recuentoActivas(filas), this.minimosCore());
  }

  private exigirMinimo(filas: readonly FilaCarta[], jugadorId: number): void {
    const r = comprobarMinimoActivo(this.recuentoActivas(filas), this.catalogo.jugador(jugadorId), this.minimosCore());
    if (!r.ok) {
      const { ok: _ok, ...detalles } = r;
      throw errores.regla('MINIMO_ACTIVO', this.textoMinimo(detalles), { ...detalles });
    }
  }

  private textoMinimo(d: { demarcacion: string; nivel: Nivel; minimo: number; activas: number }): string {
    return `Mínimo de ${d.demarcacion} ${d.nivel}: ${d.minimo}; tienes ${d.activas} activas`;
  }

  private coleccionesDePago() {
    return this.db.select().from(colecciones).where(eq(colecciones.tipo, 'pago')).orderBy(asc(colecciones.orden));
  }

  /** Cartas de las colecciones de pago: el pool del sobre de la tienda (R13). */
  private async cartasDePago(): Promise<number[]> {
    return [...new Set((await this.coleccionesDePago()).flatMap((c) => this.catalogo.cartasDe(c.id)))];
  }

  private productoColeccion(
    c: typeof colecciones.$inferSelect,
    poseidas: ReadonlySet<number>,
    adquirida: boolean,
    sobresPoseidos: ReadonlySet<string>,
  ): ProductoColeccion {
    // Spec 016 (FR-019): en el orden de su número dentro de la colección; sin número, por id.
    const numero = (id: number) => this.catalogo.numeroEn(c.id, id) ?? id;
    const ids = this.catalogo.cartasDe(c.id).sort((a, b) => numero(a) - numero(b));
    const cartas = ids.map((id) => this.catalogo.jugador(id));
    const porNivel = Object.fromEntries(NIVELES.map((n) => [n, cartas.filter((j) => j.nivel === n).length])) as Record<Nivel, number>;
    const mejores = [...cartas].sort((a: Jugador, b: Jugador) => NIVELES.indexOf(b.nivel) - NIVELES.indexOf(a.nivel) || b.media - a.media).slice(0, 3);
    const muestra = c.destacadas.length ? c.destacadas : mejores.map((j) => j.id);
    const tengo = ids.filter((id) => poseidas.has(id));
    const detalle = ids.map((id) => ({
      carta: this.catalogo.resumen(id),
      numero: numero(id),
      poseida: poseidas.has(id),
      compensacion: poseidas.has(id) ? valorDesfragmentar(this.catalogo.jugador(id).nivel) : 0,
    }));
    const regalo = c.sobreRegalo ? this.cosmeticos.cosmetico(c.sobreRegalo) : undefined;
    return {
      id: c.id,
      nombre: c.nombre,
      descripcion: c.descripcion,
      precioCentimos: c.precioCentimos,
      precioFragmentos: c.precioFragmentos!,
      numCartas: ids.length,
      porNivel,
      muestra: muestra.map((id) => this.catalogo.resumen(id)),
      poseidas: tengo.length,
      adquirida,
      soloFragmentos: tengo.length === ids.length ? tengo.reduce((a, id) => a + valorDesfragmentar(this.catalogo.jugador(id).nivel), 0) : null,
      cartas: detalle,
      compensacion: detalle.reduce((a, x) => a + x.compensacion, 0),
      sobreRegalo: regalo ? { id: regalo.id, nombre: regalo.nombre, poseido: sobresPoseidos.has(regalo.id) } : null,
      icono: `/expansiones/${c.id}/icono-256.webp`,
      iconoGrande: `/expansiones/${c.id}/icono-512.webp`,
      cartel: `/expansiones/${c.id}/cartel.webp`,
    };
  }
}

/**
 * Devolución del cobro del nivel dentro de `tx`, sin depender de `ServicioEconomia` (el cierre de la spec 018 corre antes
 * de `crearServidor`). Devuelve los fragmentos devueltos, o 0 si no había cobro o ya se devolvió (índice único).
 */
export async function devolverCobroRarezaEn(tx: Tx, partidaId: string): Promise<number> {
  const [p] = await tx.select({ anfitrionId: partidas.anfitrionId, cobro: partidas.cobroRareza }).from(partidas).where(eq(partidas.id, partidaId));
  if (!p?.cobro) return 0;
  const nuevo = await tx
    .insert(movimientosFragmentos)
    .values({ usuarioId: p.anfitrionId, importe: p.cobro, motivo: 'devolucion_nivel_rareza', referencia: partidaId })
    .onConflictDoNothing()
    .returning({ id: movimientosFragmentos.id });
  if (!nuevo.length) return 0;
  await tx
    .update(saldosFragmentos)
    .set({ saldo: sql`${saldosFragmentos.saldo} + ${p.cobro}`, actualizadoEn: new Date() })
    .where(eq(saldosFragmentos.usuarioId, p.anfitrionId));
  return p.cobro;
}
