import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { marcarPantallaVista } from '../api/cliente';
import { reproducir } from '../sonido/sonido';
import { useSesion } from '../estado/sesion';
import { BarraPrincipal } from '../componentes/BarraPrincipal';
import { Trofeo } from '../componentes/arte/Trofeo';
import { DesgloseRecompensa } from '../componentes/DesgloseRecompensa';
import { TablaCopias } from '../componentes/TablaCopias';
import { NombreEntero } from '../componentes/NombreEntero';

interface Props {
  partidaId: string;
  campeon: string;
  /** Obsoleto (spec 019): el desglose se lee de `/api/partidas/:id/recompensa`. */
  recompensaFragmentos?: number | null;
  onVolverAlMenu: () => void;
}

/**
 * Pantalla del campeón (spec 003, FR-040, FR-041; spec 004, FR-017; contracts/ui.md §5): el titular de cartel
 * «Campeones» es el protagonista, con «¡{campeón}, campeón del torneo!» en la parte superior, donde la barra
 * del botón no lo tapa (ronda 4, FR-055), y un trofeo pequeño en segundo plano. La ven todos los participantes, también cuando gana un NPC. Al mostrarse, se marca como vista.
 */
export function PantallaCampeon({ partidaId, campeon, onVolverAlMenu }: Props) {
  const invitado = useSesion((s) => s.usuario?.tipo === 'invitado');
  useEffect(() => {
    void marcarPantallaVista(partidaId, 'campeon').catch(() => undefined);
  }, [partidaId]);

  // Suena una vez por visita (spec 007, FR-013): la referencia evita el doble montaje de StrictMode.
  const sonado = useRef(false);
  useEffect(() => {
    if (sonado.current) return;
    sonado.current = true;
    reproducir('aplausos');
  }, []);

  return (
    <main className="pantalla pantalla-final campeon-torneo">
      <div className="final-escena" aria-hidden="true">
        <span className="final-haces" />
        <Trofeo className="final-trofeo" />
        <span className="final-destellos" />
      </div>
      <h1 className="cartel">Campeones</h1>
      {/* Tras el titular para el lector de pantalla; el CSS lo sube a la parte superior (FR-055). */}
      <h2 className="final-campeon">
        ¡<NombreEntero texto={campeon} />, campeón del torneo!
      </h2>
      {/* Spec 019 (FR-023): lo que cobra quien mira, con su desglose; al invitado, la invitación a registrarse. */}
      {invitado ? (
        <p className="final-recompensa">
          <Link to="/?acceso=registro">Regístrate</Link> para ganar fragmentos con tus victorias
        </p>
      ) : (
        <DesgloseRecompensa partidaId={partidaId} />
      )}
      <TablaCopias partidaId={partidaId} />
      <BarraPrincipal principal={{ etiqueta: 'Volver al menú', onClick: onVolverAlMenu }} />
    </main>
  );
}
