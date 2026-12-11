import type { RespuestaRecompensa, TipoRivalRecompensa } from '@fbd/protocol';
import { PARAMETROS_ECONOMIA } from '@fbd/domain';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/cliente';
import { Fragmentos } from './Fragmentos';

const PUESTO: Record<RespuestaRecompensa['puesto'], string> = {
  campeon: 'Campeón',
  subcampeon: 'Subcampeón',
  semifinal: 'Semifinalista',
  participa: 'Por terminar el torneo',
};
const RIVAL: Record<TipoRivalRecompensa, [string, string]> = {
  humano: ['persona', 'personas'],
  pro: ['NPC PRO', 'NPC PRO'],
  avanzado: ['NPC avanzado', 'NPC avanzados'],
  intermedio: ['NPC intermedio', 'NPC intermedios'],
  amateur: ['NPC amateur', 'NPC amateur'],
};

/**
 * Recompensa del torneo para quien mira (spec 019, FR-023): lo cobrado, de dónde sale (puesto, cada tipo de rival y el
 * bote) y si se aplicó un tope. No pinta nada si no cobró.
 */
export function DesgloseRecompensa({ partidaId }: { partidaId: string }) {
  const [r, setR] = useState<RespuestaRecompensa | null>(null);
  useEffect(() => {
    let vivo = true;
    api<RespuestaRecompensa>(`/api/partidas/${partidaId}/recompensa`, { sinCache: true }).then(
      (x) => vivo && setR(x),
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [partidaId]);
  if (!r) return null;
  const p = PARAMETROS_ECONOMIA.recompensa;
  const rivales = (Object.keys(RIVAL) as TipoRivalRecompensa[]).filter((t) => r.porRival[t].cuantos > 0);
  return (
    <div className="final-recompensa desglose-recompensa">
      <p>
        <strong>
          <Fragmentos cantidad={r.fragmentos + r.bote} signo />
        </strong>{' '}
        · <Link to="/coleccion">Ver mi colección</Link>
      </p>
      <p className="nota">
        {PUESTO[r.puesto]}
        {r.puesto === 'participa' ? (
          <>: {r.fragmentos}</>
        ) : (
          <>
            {r.porcentaje !== null && <> ({r.porcentaje} % de lo del campeón)</>}: base {r.base}
            {rivales.map((t) => (
              <span key={t}>
                {' '}
                · {r.porRival[t].cuantos} {RIVAL[t][r.porRival[t].cuantos === 1 ? 0 : 1]} +{r.porRival[t].valor}
              </span>
            ))}
          </>
        )}
        {r.topes.torneo && <> · tope de {p.topeTorneo} por torneo</>}
        {r.bote > 0 && <> · bote +{r.bote}</>}
      </p>
      {r.topes.diario && (
        <p className="nota">
          Has llegado al tope de {p.topeDiario} fragmentos por torneos en {p.ventanaHoras} h: cobrarás de nuevo cuando pase ese plazo.
        </p>
      )}
    </div>
  );
}
