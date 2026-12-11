import type { RespuestaCopias } from '@fbd/protocol';
import { useEffect, useState } from 'react';
import { api } from '../api/cliente';

const RESULTADO: Record<string, string> = { campeon: 'campeón', subcampeon: 'subcampeón', semifinal: 'semifinales' };

/**
 * «Cómo le fue a cada uno» (spec 019, FR-045): en una copia de la modalidad independiente, el resultado de cada persona en
 * la suya, con «en juego» en las que siguen abiertas. No pinta nada fuera de una copia.
 */
export function TablaCopias({ partidaId }: { partidaId: string }) {
  const [filas, setFilas] = useState<RespuestaCopias['copias'] | null>(null);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const p = await api<{ partidaOrigenId: string | null }>(`/api/partidas/${partidaId}`, { sinCache: true });
        if (!p.partidaOrigenId) return;
        const r = await api<RespuestaCopias>(`/api/partidas/${p.partidaOrigenId}/copias`, { sinCache: true });
        if (vivo) setFilas(r.copias);
      } catch {
        /* sin tabla */
      }
    })();
    return () => {
      vivo = false;
    };
  }, [partidaId]);
  if (!filas?.length) return null;
  return (
    <section className="tabla-copias" aria-label="Cómo le fue a cada uno">
      <h3>Cómo le fue a cada uno</h3>
      <p className="nota">
        {filas
          .map((f) => `${f.nombre}: ${f.estado === 'en_juego' ? 'en juego' : f.estado === 'abandonada' ? 'abandonó' : (RESULTADO[f.resultado ?? ''] ?? 'terminó')}`)
          .join(' · ')}
      </p>
    </section>
  );
}
