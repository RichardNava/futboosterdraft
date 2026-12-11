import { expect, test } from '@playwright/test';
import { registrar } from './ayudas';

/**
 * Buscar torneos (spec 019, T039; US2; SC-001, SC-002, FR-009): de la portada a la sala en menos de 30 s, el torneo lleno
 * desaparece de la lista en ≤ 5 s y el invitado ve la lista pero, al unirse, se le pide registrarse.
 */
test('de la portada a la sala de un torneo público en menos de 30 s, y el torneo lleno desaparece (SC-001, SC-002)', async ({ browser }) => {
  test.setTimeout(120_000);
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const c = await (await browser.newContext()).newPage();
  for (const p of [a, b, c]) await registrar(p);
  const r = await a.request.post('/api/partidas', { data: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2, publica: true } });
  expect(r.status()).toBe(201);
  const { id } = (await r.json()) as { id: string };

  const inicio = Date.now();
  await b.goto('/');
  await b.getByRole('link', { name: 'Buscar torneos' }).click();
  const tarjeta = b.getByRole('listitem').filter({ hasText: 'Coleccionista' }).first();
  await tarjeta.getByRole('button', { name: 'Unirse' }).click();
  await expect(b).toHaveURL(new RegExp(`/partidas/${id}/`));
  expect(Date.now() - inicio).toBeLessThan(30_000);

  // C la veía mientras tenía plaza; al llenarse (y empezar), desaparece en ≤ 5 s.
  await c.goto('/buscar-torneos');
  await expect(c.locator('.buscar-tarjeta')).toHaveCount(0, { timeout: 5_000 });
});

test('el invitado ve la lista y, al unirse, se le pide registrarse (FR-009)', async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await registrar(a);
  expect((await a.request.post('/api/partidas', { data: { modo: 'liga', numParticipantes: 4, plazasHumanas: 3, publica: true } })).status()).toBe(201);
  const g = await (await browser.newContext()).newPage();
  await g.goto('/');
  expect((await g.request.post('/api/auth/invitado')).ok()).toBe(true);
  await g.goto('/buscar-torneos');
  await g.locator('.buscar-tarjeta').first().getByRole('button', { name: 'Unirse' }).click();
  await expect(g.getByRole('link', { name: 'Regístrate' })).toBeVisible();
});
