import { useEffect, useId, useState } from 'react';
import { api } from '../api/cliente';
import { Dialogo } from './Dialogo';
import { Fragmentos } from './Fragmentos';

interface Props {
  apuesta: number;
  alAceptar: () => void;
  alCancelar: () => void;
}

/**
 * Aceptar la apuesta de un torneo antes de unirse (spec 019, FR-037): la primera vez explica qué se arriesga y cómo se
 * reparte el bote; después, solo el importe.
 */
export function DialogoApuesta({ apuesta, alAceptar, alCancelar }: Props) {
  const titulo = useId();
  const [explicada, setExplicada] = useState<boolean | null>(null);
  useEffect(() => {
    api<{ apuestasExplicadasEn: string | null }>('/api/perfil', { sinCache: true }).then(
      (p) => setExplicada(p.apuestasExplicadasEn !== null),
      () => setExplicada(false),
    );
  }, []);
  return (
    <Dialogo etiquetadoPor={titulo} alEscape={alCancelar} alPulsarFondo={alCancelar} clase="dialogo-apuesta">
      <h2 id={titulo}>
        Apuesta de <Fragmentos cantidad={apuesta} />
      </h2>
      {explicada === false && (
        <ul className="nota">
          <li>Al unirte se te retienen {apuesta} fragmentos; si sales de la sala o te expulsan, se te devuelven.</li>
          <li>El bote, sin comisión, es para el mejor humano del torneo (el campeón, si es una persona); los empatados lo reparten.</li>
          <li>Si abandonas o pasas a la IA por no jugar dos plazos seguidos, pierdes tu apuesta, que sigue en el bote.</li>
          <li>Si el torneo se cancela, todos recuperáis lo apostado.</li>
        </ul>
      )}
      <div className="acciones">
        <button type="button" onClick={alAceptar} disabled={explicada === null}>
          Apostar y unirme
        </button>
        <button type="button" className="secundario" onClick={alCancelar}>
          Cancelar
        </button>
      </div>
    </Dialogo>
  );
}
