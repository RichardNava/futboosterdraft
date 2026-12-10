import type { Cosmetico } from '@fbd/protocol';
import { useEffect, useState } from 'react';
import { useCatalogoCosmeticos } from '../estado/cosmeticos';
import { estiloDatosCesped } from './aspectoCosmetico';
import { SobreArte } from './arte/SobreArte';
import { urlEscudo } from './chapa';
import { DorsoCarta } from './DorsoCarta';

/** El cosmético en grande; null si no tiene imagen que ampliar (celebraciones, marco original). */
function arteDe(c: Cosmetico) {
  const d = (c.datos ?? {}) as { imagen?: string };
  if (c.tipo === 'escudo') return <img src={urlEscudo(c.id, 256)} alt="" width={160} height={160} />;
  if (c.tipo === 'sobre') return <SobreArte diseno={c.id} />;
  if (c.tipo === 'dorso') return <DorsoCarta imagen={d.imagen} tamanoEscudo={56} />;
  if (c.tipo === 'marco') return d.imagen ? <img src={d.imagen} alt="" width={140} height={210} /> : null;
  if (c.tipo === 'cesped') return <span className="campo" style={estiloDatosCesped(c.datos)} />;
  return null;
}

/**
 * «Mi perfil»: al pasar el ratón (o el foco) por un cosmético de las rejillas, su versión grande junto a él. Va en
 * `position: fixed` porque las rejillas tienen desplazamiento propio y recortarían una miniatura escalada.
 */
export function AmpliacionCosmetico({ ambito }: { ambito: string }) {
  const { catalogo } = useCatalogoCosmeticos();
  const [vista, setVista] = useState<{ c: Cosmetico; x: number; y: number; abajo: boolean } | null>(null);
  useEffect(() => {
    const leer = (e: Event) => {
      if (e instanceof PointerEvent && e.pointerType === 'touch') return;
      const el = e.target instanceof Element ? e.target.closest(`${ambito} [data-cosmetico]`) : null;
      const c = el && catalogo?.cosmeticos.find((x) => x.id === el.getAttribute('data-cosmetico'));
      if (!el || !c) return setVista(null);
      const r = el.getBoundingClientRect();
      // Encima si cabe; si no, debajo. Centrada en la opción, sin salirse por los lados.
      setVista({
        c,
        x: Math.min(Math.max(r.left + r.width / 2, 120), window.innerWidth - 120),
        y: r.top < 260 ? r.bottom : r.top,
        abajo: r.top < 260,
      });
    };
    const quitar = () => setVista(null);
    document.addEventListener('pointerover', leer);
    document.addEventListener('focusin', leer);
    document.addEventListener('scroll', quitar, true);
    document.documentElement.addEventListener('pointerleave', quitar);
    return () => {
      document.removeEventListener('pointerover', leer);
      document.removeEventListener('focusin', leer);
      document.removeEventListener('scroll', quitar, true);
      document.documentElement.removeEventListener('pointerleave', quitar);
    };
  }, [ambito, catalogo]);
  if (!vista) return null;
  const arte = arteDe(vista.c);
  if (!arte) return null;
  return (
    <div
      className={`ampliacion-cosmetico ampliacion-${vista.c.tipo}${vista.abajo ? ' abajo' : ''}`}
      style={{ left: vista.x, top: vista.y }}
      aria-hidden="true"
    >
      {arte}
    </div>
  );
}
