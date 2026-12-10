/**
 * Escudos, sobres y celebraciones de gol (spec 012, ronda 3) en la tienda (spec 011, US3; contracts/ui.md §5): packs arriba y, debajo, cada cosmético de pago
 * con sus dos precios (fragmentos o euros simulados) o «Comprado». Los sobres se ven cerrados y, al pasar el ratón,
 * rasgados. Un invitado ve el catálogo y, al comprar, la invitación a crear cuenta. Al pulsar una miniatura se abre
 * la previsualización a tamaño grande (con ← y → para pasar al siguiente) y desde ella se puede comprar.
 */
import type { Cosmetico, PackCosmeticos, RespuestaCompraCosmetico } from '@fbd/protocol';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { api } from '../api/cliente';
import { useAspecto } from '../estado/aspecto';
import { mostrarAviso } from '../estado/avisos';
import { reproducir } from '../sonido/sonido';
import { useCatalogoCosmeticos, useCosmeticos } from '../estado/cosmeticos';
import { NIVELES, type Nivel } from '@fbd/domain';
import { ETIQUETA_NIVEL } from '../textos/niveles';
import { estiloDatosCesped } from './aspectoCosmetico';
import { useSaldo } from '../estado/saldo';
import { SobreArte } from './arte/SobreArte';
import { urlEscudo } from './chapa';
import { DorsoCarta } from './DorsoCarta';
import { Dialogo } from './Dialogo';
import { Icono } from './Icono';
import { BotonEuros, DialogoPagoPrueba, formatoEuros, formatoFragmentos } from './DialogoPagoPrueba';
import { Fragmentos } from './Fragmentos';
import { CapaCelebracion } from './celebraciones/CapaCelebracion';
import type { CelebracionElegida } from './celebraciones/tipos';

type TipoTienda = 'escudo' | 'sobre' | 'celebracion' | 'dorso' | 'marco' | 'cesped';

/** Qué es cada cosmético, para los subtítulos y el resumen de la compra. */
const NOMBRE_TIPO: Record<TipoTienda, string> = {
  escudo: 'Escudo',
  sobre: 'Diseño de sobre',
  celebracion: 'Celebración de gol',
  dorso: 'Dorso de carta',
  marco: 'Marco de carta',
  cesped: 'Césped',
};

type Compra =
  | { tipo: 'cosmetico'; cosmetico: Cosmetico; moneda: 'eur' | 'fragmentos' }
  | { tipo: 'pack'; pack: PackCosmeticos; moneda: 'eur' | 'fragmentos' };

const BLOQUES = [
  { tipo: 'escudo', id: 'escudos', titulo: 'Escudos' },
  { tipo: 'sobre', id: 'sobres', titulo: 'Sobres' },
  { tipo: 'celebracion', id: 'celebraciones', titulo: 'Celebraciones' },
  { tipo: 'dorso', id: 'dorsos', titulo: 'Dorsos' },
  { tipo: 'marco', id: 'marcos', titulo: 'Marcos' },
  { tipo: 'cesped', id: 'cesped', titulo: 'Césped' },
] as const;

const NUEVOS = new Set<TipoTienda>(['dorso', 'marco', 'cesped']);

/** Spec 019: dorso, marco o césped en pequeño; los de por defecto, con su aspecto del juego. */
function MiniaturaNueva({ tipo, datos }: { tipo: TipoTienda; datos?: Cosmetico['datos'] }) {
  const d = (datos ?? {}) as { imagen?: string; colores?: string[] };
  if (tipo === 'cesped') return <span className="miniatura-cesped campo" style={estiloDatosCesped(datos)} />;
  return d.imagen ? <img src={d.imagen} alt="" width={48} height={72} loading="lazy" className={`miniatura-${tipo}`} /> : <span className={`miniatura-${tipo} por-defecto`} />;
}

function Miniatura({ id, tipo, datos }: { id: string; tipo: TipoTienda; datos?: Cosmetico['datos'] }) {
  if (NUEVOS.has(tipo)) return <MiniaturaNueva tipo={tipo} {...(datos ? { datos } : {})} />;
  if (tipo === 'celebracion')
    return (
      <span className="miniatura-celebracion">
        <Icono nombre="gol" tamano={36} />
      </span>
    );
  if (tipo === 'escudo')
    return (
      <img
        src={urlEscudo(id, 256)}
        alt=""
        width={64}
        height={64}
        loading="lazy"
        className="miniatura-escudo"
      />
    );
  return (
    <span className="miniatura-sobre">
      <SobreArte diseno={id} mini className="sobre-cerrado-mini" />
      <SobreArte diseno={id} mini rasgado className="sobre-rasgado-mini" />
    </span>
  );
}

type Vista =
  /** Con `pack`, el cosmético se abrió desde la previsualización del pack: se navega por sus 5 y se puede volver. */
  | { tipo: 'cosmetico'; lista: Cosmetico[]; indice: number; pack?: PackCosmeticos }
  | { tipo: 'pack'; pack: PackCosmeticos };

/** La celebración en marcha, como en «Mi perfil»; al acabar, se puede volver a ver. */
function PreviaCelebracion({ celebracion }: { celebracion: CelebracionElegida }) {
  const [vez, setVez] = useState(1);
  const [enCurso, setEnCurso] = useState(true);
  return (
    <div className="vista-previa-celebracion" aria-label="Vista previa de la celebración">
      {enCurso ? (
        <CapaCelebracion
          key={vez}
          celebracion={celebracion}
          equipo={{ nombre: 'Tu equipo', escudo: null, color: 'var(--color-accion)' }}
          goleador="Tu goleador"
          vistaPrevia
          onFin={() => setEnCurso(false)}
        />
      ) : (
        <button
          type="button"
          className="secundario"
          onClick={() => {
            setVez((n) => n + 1);
            setEnCurso(true);
          }}
        >
          Ver otra vez
        </button>
      )}
    </div>
  );
}

/** El cosmético a tamaño grande: el escudo como se ve en el juego, el sobre cerrado y abierto, la celebración en marcha. */
export function ArteGrande({ id, tipo, datos }: { id: string; tipo: TipoTienda; datos?: Cosmetico['datos'] }) {
  // Spec 019 (contracts/ui.md): dorso sobre una carta boca abajo, marco alrededor de una carta, césped con su campo.
  if (NUEVOS.has(tipo)) {
    const d = (datos ?? {}) as { imagen?: string; niveles?: Record<Nivel, string> };
    if (tipo === 'cesped') {
      return (
        <figure className="previsualizacion-cesped">
          <div className="campo" style={estiloDatosCesped(datos)} />
          <figcaption className="nota">Así se ve tu campo en la Formación y en el 2D cuando juegas en casa.</figcaption>
        </figure>
      );
    }
    return (
      <figure className={`previsualizacion-${tipo}`}>
        {tipo === 'dorso' ? (
          <DorsoCarta imagen={d.imagen} className="carta-boca-abajo" />
        ) : (
          d.niveles && (
            <ul className="marco-niveles">
              {NIVELES.map((n) => (
                <li key={n}>
                  <img src={d.niveles![n]} alt="" width={120} height={180} loading="lazy" />
                  <span className={`texto-nivel nivel-${n.toLowerCase()}`}>{ETIQUETA_NIVEL[n]}</span>
                </li>
              ))}
            </ul>
          )
        )}
        <figcaption className="nota">{tipo === 'dorso' ? 'Tus cartas boca abajo.' : 'Los cuatro niveles van juntos; cada uno conserva el color de su rareza.'}</figcaption>
      </figure>
    );
  }
  if (tipo === 'celebracion') return datos ? <PreviaCelebracion key={id} celebracion={{ id, datos } as CelebracionElegida} /> : null;
  if (tipo === 'escudo')
    return (
      <figure className="previsualizacion-escudo">
        <img src={urlEscudo(id, 512)} alt="" width={512} height={512} />
        <figcaption>
          <span className="nota">En el juego:</span>
          {[96, 40, 24].map((t) => (
            <img key={t} src={urlEscudo(id, t > 64 ? 256 : 64)} alt="" width={t} height={t} />
          ))}
        </figcaption>
      </figure>
    );
  return (
    <div className="previsualizacion-sobre">
      <figure>
        <SobreArte diseno={id} />
        <figcaption className="nota">Cerrado</figcaption>
      </figure>
      <figure>
        <SobreArte diseno={id} rasgado />
        <figcaption className="nota">Abierto</figcaption>
      </figure>
    </div>
  );
}

export function Previsualizacion({
  titulo,
  subtitulo,
  onCerrar,
  onVolver,
  navegar,
  children,
}: {
  titulo: string;
  subtitulo: string;
  onCerrar: () => void;
  /** Vuelve a la previsualización del pack (también con Escape). */
  onVolver?: () => void;
  navegar?: { anterior: () => void; siguiente: () => void; posicion: string };
  children: ReactNode;
}) {
  // ← y → pasan de cosmético estén donde estén el foco (tras comprar, el botón pulsado desaparece).
  const ir = useRef(navegar);
  ir.current = navegar;
  useEffect(() => {
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') ir.current?.anterior();
      else if (e.key === 'ArrowRight') ir.current?.siguiente();
    };
    window.addEventListener('keydown', alTecla);
    return () => window.removeEventListener('keydown', alTecla);
  }, []);
  return (
    <Dialogo etiquetadoPor="titulo-previsualizacion" alEscape={onVolver ?? onCerrar} alPulsarFondo={onCerrar}>
      <div className="previsualizacion-cosmetico">
        {onVolver && (
          <button type="button" className="texto modal-volver" onClick={onVolver}>
            <Icono nombre="flecha" tamano={20} />
            Volver al pack
          </button>
        )}
        <button type="button" className="texto modal-cerrar" onClick={onCerrar} aria-label="Cerrar">
          <Icono nombre="cerrar" tamano={20} />
        </button>
        <header>
          <h2 id="titulo-previsualizacion">{titulo}</h2>
          <p className="nota">{subtitulo}</p>
        </header>
        {children}
        {navegar && (
          <nav className="previsualizacion-navegacion" aria-label="Otros cosméticos">
            <button type="button" className="texto" onClick={navegar.anterior} aria-label="Anterior">
              <Icono nombre="flecha" tamano={20} />
            </button>
            <span className="nota" aria-live="polite">
              {navegar.posicion}
            </span>
            <button
              type="button"
              className="texto siguiente"
              onClick={navegar.siguiente}
              aria-label="Siguiente"
            >
              <Icono nombre="flecha" tamano={20} />
            </button>
          </nav>
        )}
      </div>
    </Dialogo>
  );
}

interface Props {
  invitado?: boolean;
  /** Tipos que se muestran (la subsección elegida de la tienda); por defecto, todos. */
  tipos?: readonly TipoTienda[];
  /** En «Todo»: los sueltos se desplazan dentro de su rejilla para no alargar la página. */
  compacta?: boolean;
}

/** Escaparate de cosméticos (escudos, sobres y celebraciones) con su compra. */
export function TiendaCosmeticos({ invitado = false, tipos = ['escudo', 'sobre', 'celebracion', 'dorso', 'marco', 'cesped'], compacta = false }: Props) {
  const { catalogo, error } = useCatalogoCosmeticos();
  const [compra, setCompra] = useState<Compra | null>(null);
  const [pedirCuenta, setPedirCuenta] = useState(false);
  const [vista, setVista] = useState<Vista | null>(null);
  if (error && !catalogo) return <p className="nota">No se han podido cargar los cosméticos.</p>;
  if (!catalogo) return <p className="nota">Cargando cosméticos…</p>;
  const saldo = catalogo.saldo ?? 0;
  const porId = new Map(catalogo.cosmeticos.map((c) => [c.id, c]));
  const abrir = (c: Compra) => {
    setVista(null);
    if (invitado) setPedirCuenta(true);
    else setCompra(c);
  };

  // Precio en fragmentos o en euros, o «Comprado»; en la ficha de la rejilla y en la previsualización.
  // Botón de pago con fragmentos: sin saldo suficiente no abre el pago, dice cuánto falta (los invitados ven la invitación).
  const botonFragmentos = (precio: number, nombre: string, compra: Compra, children: ReactNode) => {
    const falta = invitado ? 0 : precio - saldo;
    return (
      <button
        type="button"
        className="secundario precio-fragmentos"
        aria-disabled={falta > 0 || undefined}
        title={falta > 0 ? `Te faltan ${formatoFragmentos.format(falta)} fragmentos` : undefined}
        onClick={() =>
          falta > 0
            ? mostrarAviso('advertencia', `Te faltan ${formatoFragmentos.format(falta)} fragmentos para ${nombre}`)
            : abrir(compra)
        }
      >
        {children}
      </button>
    );
  };

  // Spec 019, rondas 7 y 8: todo cosmético de pago, suelto o en pack, se paga con fragmentos o con euros.
  const comprarCosmetico = (c: Cosmetico) => {
    if (c.poseido) return <span className="sello-adquirida pequeno">Comprado</span>;
    return (
      <span className="acciones">
        {botonFragmentos(c.precioFragmentos!, c.nombre, { tipo: 'cosmetico', cosmetico: c, moneda: 'fragmentos' }, <Fragmentos cantidad={c.precioFragmentos!} />)}
        <BotonEuros pagoEuros={catalogo.pagoEuros} onClick={() => abrir({ tipo: 'cosmetico', cosmetico: c, moneda: 'eur' })}>
          {formatoEuros.format(c.precioCentimos! / 100)}
        </BotonEuros>
      </span>
    );
  };

  const comprarPack = (p: PackCosmeticos) => {
    if (p.disponible === false) return <p className="nota">Ya tienes alguno: cómpralos sueltos</p>;
    const suelto = p.cosmeticos.reduce((t, id) => t + (porId.get(id)?.precioCentimos ?? 0), 0);
    const sueltoFragmentos = p.cosmeticos.reduce((t, id) => t + (porId.get(id)?.precioFragmentos ?? 0), 0);
    return (
      <span className="acciones">
        {botonFragmentos(
          p.precioFragmentos,
          p.nombre,
          { tipo: 'pack', pack: p, moneda: 'fragmentos' },
          <>
            5 por <Fragmentos cantidad={p.precioFragmentos} />
            {sueltoFragmentos > p.precioFragmentos && (
              <span className="ahorro"> (ahorras {formatoFragmentos.format(sueltoFragmentos - p.precioFragmentos)})</span>
            )}
          </>,
        )}
        <BotonEuros pagoEuros={catalogo.pagoEuros} onClick={() => abrir({ tipo: 'pack', pack: p, moneda: 'eur' })}>
          5 por {formatoEuros.format(p.precioCentimos / 100)}
          {suelto > p.precioCentimos && (
            <span className="ahorro"> (ahorras {formatoEuros.format((suelto - p.precioCentimos) / 100)})</span>
          )}
        </BotonEuros>
      </span>
    );
  };

  const trasComprar = (r: RespuestaCompraCosmetico) => {
    setCompra(null);
    // Caja registradora al comprar diseños de sobre (spec 012, FR-007).
    if (r.cosmeticos.some((id) => porId.get(id)?.tipo === 'sobre')) reproducir('cajaRegistradora');
    useSaldo.setState({ saldo: r.saldo });
    mostrarAviso(
      'exito',
      r.cosmeticos.length > 1
        ? `${r.cosmeticos.length} cosméticos desbloqueados`
        : 'Desbloqueado: ya puedes elegirlo en tu perfil',
    );
    void useCosmeticos.getState().recargar();
    void useAspecto.getState().recargar();
  };

  return (
    <div className="tienda-cosmeticos">
      {BLOQUES.filter((b) => tipos.includes(b.tipo)).map((b) => {
        // Spec 016 (FR-026): los sobres de regalo de las expansiones no se venden sueltos.
        const lista = catalogo.cosmeticos.filter((c) => c.tipo === b.tipo && !c.gratuito && c.vendible !== false);
        const packs = catalogo.packs.filter((p) => p.tipo === b.tipo);
        const tuyos = lista.filter((c) => c.poseido).length;
        return (
          <section key={b.id} id={b.id} className="tienda-bloque" aria-labelledby={`titulo-${b.id}`}>
            <header className="tienda-bloque-cabecera">
              <h3 id={`titulo-${b.id}`}>{b.titulo}</h3>
              {!invitado && (
                <span className="nota">
                  Tienes {tuyos} de {lista.length}
                </span>
              )}
            </header>
            {packs.length > 0 && (
              <>
            <h4 className="tienda-bloque-subtitulo">Packs: 5 a mejor precio</h4>
            <ul className="tienda-packs" aria-label={`Packs de ${b.titulo.toLowerCase()}`}>
              {packs.map((p) => (
                <li key={p.id} className="panel tienda-pack" data-pack={p.id}>
                  <h5>{p.nombre}</h5>
                  <button
                    type="button"
                    className="pack-miniaturas boton-previsualizar"
                    aria-label={`Ver el ${p.nombre} en grande`}
                    onClick={() => setVista({ tipo: 'pack', pack: p })}
                  >
                    {p.cosmeticos.map((id) => {
                      const datos = porId.get(id)?.datos;
                      return <Miniatura key={id} id={id} tipo={b.tipo} {...(datos ? { datos } : {})} />;
                    })}
                  </button>
                  {comprarPack(p)}
                </li>
              ))}
            </ul>
              </>
            )}
            {packs.length > 0 && <h4 className="tienda-bloque-subtitulo">Sueltos</h4>}
            <ul
              className={`rejilla-tienda-cosmeticos${compacta ? ' tienda-bloque-desplazable' : ''}`}
              aria-label={`${b.titulo} sueltos`}
            >
              {lista.map((c, i) => (
                <li key={c.id} className="panel tienda-cosmetico" data-cosmetico={c.id}>
                  <button
                    type="button"
                    className="boton-previsualizar"
                    aria-label={`Ver ${c.nombre} en grande`}
                    onClick={() => setVista({ tipo: 'cosmetico', lista, indice: i })}
                  >
                    <Miniatura id={c.id} tipo={b.tipo} {...(c.datos ? { datos: c.datos } : {})} />
                  </button>
                  <span className="nombre-cosmetico">{c.nombre}</span>
                  {comprarCosmetico(c)}
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {vista?.tipo === 'cosmetico' &&
        (() => {
          const c = vista.lista[vista.indice]!;
          const n = vista.lista.length;
          const ir = (paso: number) => setVista({ ...vista, indice: (vista.indice + paso + n) % n });
          return (
            <Previsualizacion
              titulo={c.nombre}
              subtitulo={
                NOMBRE_TIPO[c.tipo as TipoTienda] +
                (vista.pack ? ` · ${vista.pack.nombre}` : '')
              }
              onCerrar={() => setVista(null)}
              {...(vista.pack && { onVolver: () => setVista({ tipo: 'pack', pack: vista.pack! }) })}
              navegar={{
                anterior: () => ir(-1),
                siguiente: () => ir(1),
                posicion: `${vista.indice + 1} de ${n}`,
              }}
            >
              <ArteGrande id={c.id} tipo={c.tipo as TipoTienda} datos={c.datos} />
              {comprarCosmetico(c)}
            </Previsualizacion>
          );
        })()}
      {vista?.tipo === 'pack' && (
        <Previsualizacion
          titulo={vista.pack.nombre}
          subtitulo={`Pack de ${BLOQUES.find((b) => b.tipo === vista.pack.tipo)?.titulo.toLowerCase() ?? 'cosméticos'}`}
          onCerrar={() => setVista(null)}
        >
          <ul className={`previsualizacion-pack ${vista.pack.tipo}`}>
            {vista.pack.cosmeticos.map((id, i, ids) => (
              <li key={id}>
                <button
                  type="button"
                  className="boton-previsualizar"
                  aria-label={`Ver ${porId.get(id)?.nombre ?? id} en grande`}
                  onClick={() =>
                    setVista({
                      tipo: 'cosmetico',
                      lista: ids.flatMap((x) => porId.get(x) ?? []),
                      indice: i,
                      pack: vista.pack,
                    })
                  }
                >
                  {vista.pack.tipo === 'escudo' ? (
                    <img src={urlEscudo(id, 256)} alt="" width={160} height={160} />
                  ) : vista.pack.tipo === 'sobre' ? (
                    <SobreArte diseno={id} />
                  ) : (
                    <img src={(porId.get(id)?.datos as { imagen?: string } | undefined)?.imagen} alt="" width={120} height={180} className={`miniatura-${vista.pack.tipo}`} />
                  )}
                  <span>{porId.get(id)?.nombre ?? id}</span>
                </button>
              </li>
            ))}
          </ul>
          {comprarPack(vista.pack)}
        </Previsualizacion>
      )}
      {compra?.tipo === 'cosmetico' && (
        <DialogoPagoPrueba<RespuestaCompraCosmetico>
          titulo={compra.cosmetico.nombre}
          resumen={
            <p>
              {NOMBRE_TIPO[compra.cosmetico.tipo as TipoTienda]} para tu cuenta.
              {compra.moneda === 'fragmentos' && (
                <>
                  {' '}
                  Tienes <Fragmentos cantidad={saldo} />.
                </>
              )}
            </p>
          }
          {...(compra.moneda === 'eur'
            ? { precioCentimos: compra.cosmetico.precioCentimos! }
            : { precioFragmentos: compra.cosmetico.precioFragmentos! })}
          comprar={(idCompra) =>
            api(`/api/tienda/cosmeticos/${compra.cosmetico.id}/comprar`, {
              cuerpo: { idCompra, moneda: compra.moneda },
            })
          }
          onHecho={trasComprar}
          onCancelar={() => setCompra(null)}
        />
      )}
      {compra?.tipo === 'pack' && (
        <DialogoPagoPrueba<RespuestaCompraCosmetico>
          titulo={compra.pack.nombre}
          resumen={
            <p>
              {compra.pack.cosmeticos.map((id) => porId.get(id)?.nombre ?? id).join(', ')}.
              {compra.moneda === 'fragmentos' && (
                <>
                  {' '}
                  Tienes <Fragmentos cantidad={saldo} />.
                </>
              )}
            </p>
          }
          {...(compra.moneda === 'eur' ? { precioCentimos: compra.pack.precioCentimos } : { precioFragmentos: compra.pack.precioFragmentos })}
          comprar={(idCompra) =>
            api(`/api/tienda/packs/${compra.pack.id}/comprar`, { cuerpo: { idCompra, moneda: compra.moneda } })
          }
          onHecho={trasComprar}
          onCancelar={() => setCompra(null)}
        />
      )}
      {pedirCuenta && (
        <Dialogo
          etiquetadoPor="titulo-pedir-cuenta"
          alEscape={() => setPedirCuenta(false)}
          alPulsarFondo={() => setPedirCuenta(false)}
        >
          <h2 id="titulo-pedir-cuenta">Crea tu cuenta para comprar</h2>
          <p>
            La colección y la tienda son para usuarios registrados. Crea tu cuenta para conservar tus cartas y
            ganar fragmentos con tus victorias.
          </p>
          <div className="acciones">
            <button type="button" className="secundario" onClick={() => setPedirCuenta(false)}>
              Ahora no
            </button>
            <Link className="boton boton-principal" to="/?acceso=registro">
              Crear cuenta
            </Link>
          </div>
        </Dialogo>
      )}
    </div>
  );
}
