/**
 * Esquema base de persistencia (T023; data-model §1.1, §2.1–§2.3).
 *
 * Las tablas de usuarios y sesiones las usa Better Auth (research R12). Sus columnas deben tener las
 * claves que espera la librería; el `apodo` del modelo de datos es el campo `name`, y el `tipo`
 * ('registrado' | 'invitado') se deriva de `isAnonymous`.
 */
import type { Carruseles, Dificultad, ModoIncidencias, NivelRareza } from '@fbd/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// ---------- Better Auth ----------

/** Tabla de usuarios (registrados e invitados). */
export const usuarios = pgTable(
  'usuarios',
  {
    id: text('id').primaryKey(),
    /** Apodo visible (3–20 caracteres). */
    name: text('apodo').notNull(),
    email: text('email').notNull(),
    emailVerified: boolean('email_verificado').notNull().default(false),
    image: text('imagen'),
    isAnonymous: boolean('es_invitado').notNull().default(false),
    createdAt: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
    /** Spec 017 (R16): el rol «invitado» se deriva de `es_invitado`. */
    rol: text('rol').$type<'jugador' | 'betatester' | 'administrador'>().notNull().default('jugador'),
    suspendidaEn: timestamp('suspendida_en', { withTimezone: true }),
    /** Versión de los términos aceptados al registrarse y cuándo (spec 017, FR-058); null en invitados y cuentas anteriores. */
    terminosVersion: text('terminos_version'),
    terminosAceptadosEn: timestamp('terminos_aceptados_en', { withTimezone: true }),
    /** Recibir por correo los avisos de las partidas (spec 017, FR-056). */
    avisosCorreo: boolean('avisos_correo').notNull().default(true),
  },
  (t) => [
    uniqueIndex('usuarios_email_uq').on(t.email),
    check('usuarios_rol_ck', sql`${t.rol} in ('jugador','betatester','administrador')`),
    check('usuarios_invitado_rol_ck', sql`not ${t.isAnonymous} or ${t.rol} = 'jugador'`),
    check('usuarios_admin_suspension_ck', sql`${t.rol} <> 'administrador' or ${t.suspendidaEn} is null`),
    check('usuarios_invitado_suspension_ck', sql`not ${t.isAnonymous} or ${t.suspendidaEn} is null`),
  ],
);

/** Tabla de sesiones de Better Auth. */
export const sesiones = pgTable(
  'sesiones',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull(),
    userId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expira_en', { withTimezone: true }).notNull(),
    ipAddress: text('ip'),
    userAgent: text('user_agent'),
    createdAt: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('sesiones_token_uq').on(t.token)],
);

export const cuentas = pgTable('cuentas', {
  id: text('id').primaryKey(),
  accountId: text('cuenta_id').notNull(),
  providerId: text('proveedor_id').notNull(),
  userId: text('usuario_id')
    .notNull()
    .references(() => usuarios.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expira_en', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expira_en', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
});

export const verificaciones = pgTable('verificaciones', {
  id: text('id').primaryKey(),
  identifier: text('identificador').notNull(),
  value: text('valor').notNull(),
  expiresAt: timestamp('expira_en', { withTimezone: true }).notNull(),
  createdAt: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- Catálogo ----------

/** Tabla de cartas del catálogo. */
export const jugadores = pgTable(
  'jugadores',
  {
    id: integer('id').primaryKey(),
    nombre: text('nombre').notNull(),
    apellidos: text('apellidos').notNull(),
    /** Nombre destacado en la carta (spec 006, migración 0011). */
    nombreCarta: text('nombre_carta').notNull(),
    nacionalidad: text('nacionalidad').notNull(),
    fechaNacimiento: text('fecha_nacimiento').notNull(),
    altura: integer('altura').notNull(),
    demarcacion: text('demarcacion').notNull(),
    posicion: text('posicion').array().notNull(),
    historia: text('historia').notNull(),
    stats: jsonb('stats').notNull(),
    media: real('media').notNull(),
    virtudes: text('virtudes').array().notNull(),
    /** Defectos de la carta (spec 005, migración 0010). */
    defectos: text('defectos').array().notNull().default(sql`'{}'::text[]`),
    nivel: text('nivel').notNull(),
    /** Imagen superior y fondo de la carta (spec 006, R7). La pertenencia a colecciones va en `colecciones_cartas`. */
    imagen: text('imagen').notNull(),
    imagenBg: text('imagen_bg').notNull(),
    /** Identidad alternativa de la carta (spec 011, data-model §6): los tres nombres o ninguno. */
    nombreAlt: text('nombre_alt'),
    apellidosAlt: text('apellidos_alt'),
    nombreCartaAlt: text('nombre_carta_alt'),
    imagenAlt: text('imagen_alt'),
    /** Fondo alternativo (spec 019, R20). */
    imagenBgAlt: text('imagen_bg_alt'),
  },
  (t) => [
    check('jugadores_demarcacion_ck', sql`${t.demarcacion} in ('POR','DEF','MED','DEL')`),
    check('jugadores_nivel_ck', sql`${t.nivel} in ('Superclase','Crack','Legendario','GOAT')`),
    check('jugadores_altura_ck', sql`${t.altura} between 150 and 215`),
  ],
);

// ---------- Partidas ----------

/** Tabla de partidas. */
export const partidas = pgTable(
  'partidas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    anfitrionId: text('anfitrion_id')
      .notNull()
      .references(() => usuarios.id),
    modo: text('modo').notNull(),
    numParticipantes: integer('num_participantes').notNull(),
    /** Plazas reservadas a personas, incluido el anfitrión; el resto son NPC. */
    plazasHumanas: integer('plazas_humanas').notNull(),
    plazoJornadaHoras: integer('plazo_jornada_horas').notNull().default(24),
    npcConfig: jsonb('npc_config').notNull().default(sql`'[]'::jsonb`),
    /** Niveles del relleno automático de NPC (spec 003, FR-038a). */
    dificultad: text('dificultad').$type<Dificultad>().notNull().default('normal'),
    tiempos: jsonb('tiempos').notNull(),
    colecciones: text('colecciones').array().notNull().default(sql`ARRAY['core']::text[]`),
    /** Foto de las cartas activas del anfitrión registrado al crear la partida (spec 006, R12); null = `colecciones`. */
    poolCartas: integer('pool_cartas').array(),
    estado: text('estado').notNull().default('buscando'),
    semilla: text('semilla').notNull(),
    /** Versión del catálogo con que se juega (spec 005, FR-036): 1 = cartas anteriores a la spec 005. */
    versionCatalogo: integer('version_catalogo').notNull().default(1),
    /** Formación común y Estado de forma del modo duelos (spec 005, FR-061): `ConfigDuelos`, o null. */
    configDuelos: jsonb('config_duelos'),
    /** Identidad de las cartas, copiada del ajuste al crear la partida (spec 011, FR-018). */
    identidad: text('identidad').$type<'real' | 'alternativa'>().notNull().default('real'),
    /** Nivel de rareza del draft (spec 013, FR-016, FR-018). */
    nivelRareza: text('nivel_rareza').$type<NivelRareza>().notNull().default('moderado'),
    /** Fragmentos cobrados por el nivel (FR-033); null = gratis. */
    cobroRareza: integer('cobro_rareza'),
    /** `Idempotency-Key` del envío del formulario de crear partida (FR-033). */
    claveCreacion: text('clave_creacion'),
    /** Sala pública (spec 019, FR-001) y su publicación, que abre los 60 min de FR-005. */
    publica: boolean('publica').notNull().default(false),
    publicadaEn: timestamp('publicada_en', { withTimezone: true }),
    /** Modalidad del torneo (spec 019, FR-040) y apuesta por persona (FR-030; 0 = sin apuesta). */
    modalidad: text('modalidad').$type<'compartida' | 'independiente'>().notNull().default('compartida'),
    apuesta: integer('apuesta').notNull().default(0),
    /** Plazo de jornada en minutos (spec 019, R12); sustituye a `plazo_jornada_horas`. */
    plazoJornadaMin: integer('plazo_jornada_min').notNull().default(60),
    /** Tipo de ruleta del Modo Ruleta (spec 019, FR-061); null en los demás modos. */
    tipoRuleta: text('tipo_ruleta').$type<'comun' | 'individual'>(),
    /** Partida madre de una copia de la modalidad independiente (spec 019, R10). */
    partidaOrigenId: uuid('partida_origen_id'),
    creadaEn: timestamp('creada_en', { withTimezone: true }).notNull().defaultNow(),
    actualizadaEn: timestamp('actualizada_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('partidas_estado_idx').on(t.estado),
    uniqueIndex('partidas_anfitrion_clave_uq').on(t.anfitrionId, t.claveCreacion).where(sql`${t.claveCreacion} is not null`),
    check('partidas_nivel_rareza_ck', sql`${t.nivelRareza} in ('pobre','escaso','moderado','abundante','rico')`),
    check('partidas_modo_ck', sql`${t.modo} in ('liga','playoff','mixto','duelos','ruleta')`),
    check('partidas_modalidad_ck', sql`${t.modalidad} in ('compartida','independiente')`),
    check('partidas_apuesta_ck', sql`${t.apuesta} between 0 and 20 and (${t.apuesta} = 0 or ${t.modalidad} = 'compartida')`),
    check(
      'partidas_tipo_ruleta_ck',
      sql`(${t.tipoRuleta} is null or ${t.tipoRuleta} in ('comun','individual')) and (${t.modo} <> 'ruleta' or ${t.tipoRuleta} is not null)`,
    ),
    index('partidas_publicas_idx').on(t.estado).where(sql`${t.publica}`),
    index('partidas_origen_idx').on(t.partidaOrigenId),
    // "Liga 4–8; playoff ∈ {4, 8, 16}; mixto = 8; duelos como el playoff"
    check(
      'partidas_num_participantes_ck',
      sql`(${t.modo} = 'liga' and ${t.numParticipantes} between 4 and 8)
        or (${t.modo} = 'playoff' and ${t.numParticipantes} in (4, 8, 16))
        or (${t.modo} = 'mixto' and ${t.numParticipantes} = 8)
        or (${t.modo} = 'duelos' and ${t.numParticipantes} in (4, 8, 16))
        or (${t.modo} = 'ruleta' and ${t.numParticipantes} in (2, 4))`,
    ),
    check(
      'partidas_estado_ck',
      sql`${t.estado} in ('buscando','en_draft','en_torneo','en_copias','terminada','cancelada','abandonada')`,
    ),
    check('partidas_dificultad_ck', sql`${t.dificultad} in ('facil','normal','dificil','extrema')`),
  ],
);

/** Tabla de participantes de cada partida (humanos y NPC). */
export const participantes = pgTable(
  'participantes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    partidaId: uuid('partida_id')
      .notNull()
      .references(() => partidas.id, { onDelete: 'cascade' }),
    tipo: text('tipo').notNull(),
    usuarioId: text('usuario_id').references(() => usuarios.id),
    nivelNPC: text('nivel_npc'),
    nombreEquipo: text('nombre_equipo').notNull(),
    mesaIndice: integer('mesa_indice'),
    asiento: integer('asiento'),
    controladoPorNPC: boolean('controlado_por_npc').notNull().default(false),
    /** { primera, segunda }, cada una { diseno, colores } (v2, spec 003; la 0008 convierte las v1). */
    equipaciones: jsonb('equipaciones'),
    /** Última modalidad usada al abrir un partido: preselecciona el selector (spec 003, FR-032). */
    ultimaModalidad: text('ultima_modalidad'),
    /** Pantallas de final de torneo ya vistas (spec 003, FR-041). */
    derrotaVistaEn: timestamp('derrota_vista_en', { withTimezone: true }),
    campeonVistoEn: timestamp('campeon_visto_en', { withTimezone: true }),
    /** Escudo elegido para esta partida (spec 011, data-model §5); null = asignado, de NPC o círculo. Sin FK. */
    escudo: text('escudo'),
    /** Celebración de gol y modo de incidencias copiados del perfil al unirse (spec 012); FK en la 0015. */
    celebracion: text('celebracion'),
    modoIncidencias: text('modo_incidencias').$type<ModoIncidencias>().notNull().default('automatico'),
    /** Estado de la apuesta (spec 019, R8); null sin apuesta. */
    apuestaEstado: text('apuesta_estado').$type<'retenida' | 'devuelta' | 'perdida' | 'cobrada'>(),
    /** Plazos seguidos sin jugar en la compartida (spec 019, R12); a 2 pasa a la IA. */
    plazosSinJugar: integer('plazos_sin_jugar').notNull().default(0),
    /** En una copia, el participante de la madre cuyo equipo copia (spec 019, R10). */
    origenParticipanteId: uuid('origen_participante_id'),
    /** Dorso, marco y césped copiados del perfil al unirse (spec 019, R17); null = por defecto. */
    dorso: text('dorso'),
    marco: text('marco'),
    cesped: text('cesped'),
    unidoEn: timestamp('unido_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('participantes_partida_idx').on(t.partidaId),
    index('participantes_usuario_idx').on(t.usuarioId),
    uniqueIndex('participantes_partida_usuario_uq').on(t.partidaId, t.usuarioId),
    // Nombre único por partida sin distinguir mayúsculas (spec 003, FR-043; migración 0008).
    uniqueIndex('participantes_nombre_equipo_uq').on(t.partidaId, sql`lower(${t.nombreEquipo})`),
    check('participantes_tipo_ck', sql`${t.tipo} in ('humano','npc')`),
    check(
      'participantes_humano_ck',
      sql`(${t.tipo} = 'humano' and ${t.usuarioId} is not null) or (${t.tipo} = 'npc' and ${t.nivelNPC} is not null)`,
    ),
    check(
      'participantes_nivel_ck',
      sql`${t.nivelNPC} is null or ${t.nivelNPC} in ('amateur','intermedio','avanzado','PRO')`,
    ),
    check('participantes_modalidad_ck', sql`${t.ultimaModalidad} is null or ${t.ultimaModalidad} in ('rapida','2d')`),
    check('participantes_modo_incidencias_ck', sql`${t.modoIncidencias} in ('automatico','control_total')`),
    check(
      'participantes_apuesta_estado_ck',
      sql`${t.apuestaEstado} is null or ${t.apuestaEstado} in ('retenida','devuelta','perdida','cobrada')`,
    ),
  ],
);

/**
 * Perfil de un usuario registrado (spec 003, data-model §5): última modalidad usada (migración 0006) y, desde la
 * 0008, el nombre de equipo y las equipaciones por defecto. Es independiente de las tablas de Better Auth.
 */
export const perfilesUsuario = pgTable(
  'perfiles_usuario',
  {
    usuarioId: text('usuario_id')
      .primaryKey()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    ultimaModalidad: text('ultima_modalidad'),
    /** Nombre de equipo y equipaciones (v2) por defecto para las partidas nuevas (spec 003, FR-042a, FR-045). */
    nombreEquipo: text('nombre_equipo'),
    equipaciones: jsonb('equipaciones'),
    /** Aspecto (spec 011, data-model §4). FK a `cosmeticos` en la migración 0014. */
    escudo: text('escudo'),
    sobreFavorito: text('sobre_favorito'),
    sobreCarrusel: boolean('sobre_carrusel').notNull().default(false),
    sobresMarcados: text('sobres_marcados').array().notNull().default(sql`'{}'::text[]`),
    sobreBaraja: text('sobre_baraja').array().notNull().default(sql`'{}'::text[]`),
    sobreUltimo: text('sobre_ultimo'),
    /** Celebración de gol favorita (null = la del juego) y modo de incidencias (spec 012, migración 0015). */
    celebracion: text('celebracion'),
    modoIncidencias: text('modo_incidencias').$type<ModoIncidencias>().notNull().default('automatico'),
    /** Dorso, marco y césped elegidos (spec 019, R17); null = los de por defecto. */
    dorso: text('dorso'),
    marco: text('marco'),
    cesped: text('cesped'),
    /** Carrusel de escudo, celebración, dorso, marco y césped (spec 019, ronda 3; migración 0021). */
    carruseles: jsonb('carruseles').$type<Carruseles>().notNull().default({}),
    /** Primera vez que aceptó una apuesta, tras ver la explicación (spec 019, FR-037). */
    apuestasExplicadasEn: timestamp('apuestas_explicadas_en', { withTimezone: true }),
    actualizadoEn: timestamp('actualizado_en', { withTimezone: true }).notNull(),
  },
  (t) => [
    check('perfiles_usuario_modalidad_ck', sql`${t.ultimaModalidad} is null or ${t.ultimaModalidad} in ('rapida','2d')`),
    check('perfiles_usuario_modo_incidencias_ck', sql`${t.modoIncidencias} in ('automatico','control_total')`),
  ],
);

/** Usuarios expulsados de una sala, que no pueden volver a unirse (spec 019, R3). */
export const expulsiones = pgTable(
  'expulsiones',
  {
    partidaId: uuid('partida_id')
      .notNull()
      .references(() => partidas.id, { onDelete: 'cascade' }),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    porUsuarioId: text('por_usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    creadaEn: timestamp('creada_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: 'expulsiones_pk', columns: [t.partidaId, t.usuarioId] })],
);

/** Peticiones ya procesadas por partida, para descartar duplicados (FR-062). */
export const peticionesProcesadas = pgTable(
  'peticiones_procesadas',
  {
    partidaId: text('partida_id').notNull(),
    requestId: text('request_id').notNull(),
    respuesta: jsonb('respuesta').notNull(),
    creadaEn: timestamp('creada_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.partidaId, t.requestId] }), index('peticiones_procesadas_creada_idx').on(t.creadaEn)],
);
