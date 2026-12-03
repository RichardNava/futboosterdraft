import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

/** Spec 017, lista de seguridad y cumplimiento (FR-055 a FR-058): registro, textos legales y datos de la cuenta. */

test('registro: la casilla de edad y términos empieza sin marcar y es obligatoria', async ({ page }) => {
  await page.goto('/?acceso=registro');
  await expect(page.getByRole('heading', { name: 'Crear cuenta' })).toBeVisible();
  await page.getByLabel('Apodo').fill('Cumplidor');
  await page.getByLabel('Correo electrónico').fill(`${randomUUID()}@pruebas.test`);
  await page.getByLabel('Contraseña').fill('contraseña-segura');
  const casilla = page.getByRole('checkbox', { name: /14 años o más/ });
  await expect(casilla).not.toBeChecked();
  await expect(page.getByRole('link', { name: 'términos', exact: true })).toHaveAttribute('href', '/terminos');
  await expect(page.getByRole('link', { name: 'política de privacidad' })).toHaveAttribute('href', '/privacidad');

  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Crear cuenta' })).toBeVisible();
  await casilla.check();
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Crear cuenta' })).toBeHidden();
});

test('textos legales: borradores marcados y pie con el aviso de IA', async ({ page }) => {
  for (const [ruta, titulo] of [
    ['/privacidad', 'Política de privacidad'],
    ['/terminos', 'Términos y condiciones'],
    ['/reembolsos', 'Política de reembolsos'],
    ['/aviso-legal', 'Aviso legal y contacto'],
  ]) {
    await page.goto(ruta!);
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
    await expect(page.getByText('Borrador sin revisión legal')).toBeVisible();
  }
  await page.goto('/');
  const pie = page.locator('.pie-legal');
  await expect(pie.getByRole('link', { name: 'Privacidad' })).toBeVisible();
  await expect(pie).toContainText('generados con IA');
});

test('perfil: descargar los datos y dejar de recibir avisos por correo', async ({ page }) => {
  await page.goto('/');
  const r = await page.request.post('/api/auth/registro', { data: { email: `${randomUUID()}@pruebas.test`, aceptaTerminos: true, password: 'contraseña-segura', apodo: 'Datos' } });
  expect(r.ok()).toBe(true);
  await page.goto('/perfil');
  await expect(page.getByRole('heading', { name: 'Tus datos' })).toBeVisible();
  const descarga = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Descargar mis datos' }).click();
  expect((await descarga).suggestedFilename()).toBe('futboosterdraft-mis-datos.json');

  const avisos = page.getByRole('checkbox', { name: /avisos de mis partidas/ });
  await expect(avisos).toBeChecked();
  await avisos.uncheck();
  await expect(avisos).not.toBeChecked();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /avisos de mis partidas/ })).not.toBeChecked();
});
