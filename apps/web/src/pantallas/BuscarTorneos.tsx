import type { RespuestaPublicas, TorneoPublico } from '@fbd/protocol';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { PARAMETROS_SALA_PUBLICA } from '@fbd/domain';
import { api, ErrorApi } from '../api/cliente';
import { Aviso } from '../componentes/Aviso';
import { BarraPrincipal } from '../componentes/BarraPrincipal';
import { DialogoApuesta } from '../componentes/DialogoApuesta';
import { EstadoVacio } from '../componentes/EstadoVacio';
import { Fragmentos } from '../componentes/Fragmentos';
import { Insignia } from '../componentes/Insignia';
import { mostrarAviso } from '../estado/avisos';
import { useSesion } from '../estado/sesion';
import { ETIQUETA_DIFICULTAD, ETIQUETA_RAREZA } from '../textos/niveles';
import { ETIQUETA_MODALIDAD, ETIQUETA_MODO_TORNEO, textoPlazo } from '../textos/torneos';

const MODOS = ['', 'liga', 'playoff', 'mixto', 'duelos', 'ruleta'] as const;

/**
 * Buscar torneos (spec 019, US2; FR-002, FR-003, FR-009; contracts/ui.md): los torneos públicos en tarjetas, con filtro
 * por modo arriba. Se consulta cada 3 s solo con la pestaña visible (R1). Un invitado ve la lista y, al unirse, se le
 * pide registrarse; con apuesta, se acepta antes (FR-037).
 */
export function BuscarTorneos() {
  const navegar = useNavigate();
  const invitado = useSesion((s) => s.usuario?.tipo !== 'registrado');
  const [modo, setModo] = useState<(typeof MODOS)[number]>('');
  const [torneos, setTorneos] = useState<TorneoPublico[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [apostando, setApostando] = useState<TorneoPublico | null>(null);
  const [pidiendoRegistro, setPidiendoRegistro] = useState(false);

  const cargar = useCallback(() => {
    api<RespuestaPublicas>(`/api/partidas/publicas${modo ? `?modo=${modo}` : ''}`, { sinCache: true })
      .then((r) => {
        setTorneos(r.torneos);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : 'No se ha podido cargar la lista'));
  }, [modo]);

  useEffect(() => {
    cargar();
    const intervalo = setInterval(() => {
      if (document.visibilityState === 'visible') cargar();
    }, PARAMETROS_SALA_PUBLICA.sondeoListaS * 1000);
    const alVolver = () => document.visibilityState === 'visible' && cargar();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [cargar]);

  const unirse = async (t: TorneoPublico, aceptada = false) => {
    if (invitado) {
      setPidiendoRegistro(true);
      return;
    }
    if (t.apuesta > 0 && !aceptada) {
      setApostando(t);
      return;
    }
    setApostando(null);
    try {
      await api(`/api/partidas/${t.id}/unirse`, { metodo: 'POST', idempotente: true, ...(t.apuesta > 0 ? { cuerpo: { apuestaAceptada: t.apuesta } } : {}) });
      navegar(`/partidas/${t.id}/sala`);
    } catch (e) {
      mostrarAviso('error', e instanceof ErrorApi ? e.message : 'No te has podido unir al torneo');
      cargar();
    }
  };

  return (
    <main className="pantalla buscar-torneos">
      <header className="cabecera-pantalla">
        <h1>Buscar torneos</h1>
        <label className="buscar-filtro">
          Modo
          <select value={modo} onChange={(e) => setModo(e.target.value as (typeof MODOS)[number])}>
            {MODOS.map((m) => (
              <option key={m} value={m}>
                {m ? ETIQUETA_MODO_TORNEO[m] : 'Todos'}
              </option>
            ))}
          </select>
        </label>
      </header>
      {error && (
        <Aviso tipo="error">
          <p>{error}</p>
        </Aviso>
      )}
      {torneos?.length === 0 && (
        <EstadoVacio
          mensaje="Ahora mismo no hay torneos buscando jugadores. Crea uno y marca «Buscar jugadores»."
          accion={
            <Link className="boton" to="/partidas/nueva">
              Crear partida
            </Link>
          }
        />
      )}
      <ul className="buscar-lista" aria-label="Torneos públicos">
        {torneos?.map((t) => (
          <li key={t.id} className="panel buscar-tarjeta">
            <h2>
              {ETIQUETA_MODO_TORNEO[t.modo]} <span className="nota">de {t.anfitrion}</span>
            </h2>
            <p className="buscar-plazas">
              <strong>{t.plazas.libres}</strong> plazas libres de {t.plazas.total} · {t.plazas.humanos} {t.plazas.humanos === 1 ? 'persona' : 'personas'}
              {t.plazas.npc > 0 && <> · {t.plazas.npc} NPC</>}
            </p>
            <p className="nota">
              {ETIQUETA_MODALIDAD[t.modalidad]}
              {t.modalidad === 'compartida' && <> · {textoPlazo(t.plazoJornadaMin)} por jornada</>} · {ETIQUETA_DIFICULTAD[t.dificultad]} · Rareza{' '}
              {t.nivelRareza === 'no_aplica' ? 'no aplica' : ETIQUETA_RAREZA[t.nivelRareza].toLowerCase()}
            </p>
            {(t.duelos || t.tipoRuleta) && (
              <p className="nota">
                {t.duelos && (
                  <>
                    {t.duelos.formacion} · Estado de forma {t.duelos.estadoForma ? 'sí' : 'no'}
                  </>
                )}
                {t.tipoRuleta && <> · Ruleta {t.tipoRuleta === 'comun' ? 'común' : 'individual'}</>}
              </p>
            )}
            <p className="nota">
              {t.colecciones.length > 1 && <Insignia texto="Con expansiones" suave />} Campeón: hasta <Fragmentos cantidad={t.recompensaCampeonEstimada} />
              {t.apuesta > 0 && (
                <>
                  {' '}
                  · Apuesta <Fragmentos cantidad={t.apuesta} />
                </>
              )}
            </p>
            <button type="button" onClick={() => void unirse(t)}>
              Unirse
            </button>
          </li>
        ))}
      </ul>
      {apostando && <DialogoApuesta apuesta={apostando.apuesta} alAceptar={() => void unirse(apostando, true)} alCancelar={() => setApostando(null)} />}
      {pidiendoRegistro && (
        <Aviso tipo="informacion">
          <p>
            Para jugar con otras personas necesitas una cuenta. <Link to="/?acceso=registro">Regístrate</Link>: conservas tus partidas de invitado.
          </p>
        </Aviso>
      )}
      <BarraPrincipal principal={{ etiqueta: 'Crear partida', onClick: () => navegar('/partidas/nueva') }} estado="La lista se actualiza sola mientras la miras." />
    </main>
  );
}
