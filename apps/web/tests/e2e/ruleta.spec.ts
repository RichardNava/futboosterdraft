import { expect, test, type Page } from '@playwright/test';
import { registrar } from './ayudas';

/**
 * Modo Ruleta con 4 humanos (spec 019, T077; SC-010): los cuatro eligen en las 11 rondas desde su pantalla y la partida
 * termina el draft con 11 cartas por equipo y sigue por Duelos.
 */
/** Ronda 6: la ruleta no gira sola; quien tira pulsa «Tirar» (o cualquier tecla). */
async function tirar(p: Page): Promise<void> {
  const boton = p.getByRole('button', { name: 'Tirar' });
  if (await boton.waitFor({ timeout: 10_000 }).then(() => true, () => false)) await boton.click();
}

async function elegirRonda(p: Page): Promise<void> {
  const carta = p.locator('.ruleta-cartas .carta-cuerpo[role="button"]').first();
  // Ronda 4: la ruleta gira y las cartas se voltean antes de poder elegir (unos 9 s).
  if (!(await carta.waitFor({ timeout: 15_000 }).then(() => true, () => false))) return;
  await carta.click();
  // Si la carta cabe en varios huecos, se resaltan y se toca uno.
  const hueco = p.locator('.ruleta-hueco.resaltado').first();
  if (await hueco.isVisible({ timeout: 500 }).catch(() => false)) await hueco.click();
}

test('una Ruleta de 4 humanos de punta a punta (SC-010)', async ({ browser }) => {
  test.setTimeout(240_000);
  const paginas = await Promise.all(Array.from({ length: 4 }, async () => (await browser.newContext()).newPage()));
  for (const p of paginas) await registrar(p);
  const [a, ...otros] = paginas as [Page, ...Page[]];
  // Ronda 4: la Ruleta se compra en «Modos de juego» (aquí, con fragmentos de prueba).
  expect((await a.request.post('/api/dev/fragmentos', { data: { fragmentos: 2000 } })).ok()).toBe(true);
  expect((await a.request.post('/api/tienda/modos/ruleta/comprar', { data: { idCompra: crypto.randomUUID(), moneda: 'fragmentos' } })).ok()).toBe(true);
  const r = await a.request.post('/api/partidas', {
    data: { modo: 'ruleta', numParticipantes: 4, plazasHumanas: 4, modalidad: 'compartida', ruleta: { tipo: 'comun', formacion: '4-3-3', estadoForma: true } },
  });
  expect(r.status()).toBe(201);
  const { id } = (await r.json()) as { id: string };
  for (const p of otros) expect((await p.request.post(`/api/partidas/${id}/unirse`)).ok()).toBe(true);
  expect((await a.request.post(`/api/partidas/${id}/iniciar`)).ok()).toBe(true);
  for (const p of paginas) await p.goto(`/partidas/${id}/ruleta`);

  for (let ronda = 1; ronda <= 11; ronda++) {
    await expect(a.getByRole('heading', { name: `Ronda ${ronda} de 11` })).toBeVisible({ timeout: 20_000 });
    // Los cuatro tiran primero para que los giros vayan a la vez, como en la partida real.
    for (const p of paginas) await tirar(p);
    for (const p of paginas) await elegirRonda(p);
  }
  await expect(a).toHaveURL(new RegExp(`/partidas/${id}/(plantillas|alineacion|torneo)`), { timeout: 20_000 });
  const plantillas = (await (await a.request.get(`/api/partidas/${id}/plantillas`)).json()) as { jugadores: unknown[] }[];
  expect(plantillas).toHaveLength(4);
  for (const pl of plantillas) expect(pl.jugadores).toHaveLength(11);
  const partida = (await (await a.request.get(`/api/partidas/${id}`)).json()) as { estado: string; modo: string };
  expect(partida).toMatchObject({ estado: 'en_torneo', modo: 'ruleta' });
});
