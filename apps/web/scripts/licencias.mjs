// Avisos de licencia del software de terceros que se distribuye con la web (spec 017, lista de seguridad y
// cumplimiento): MIT, ISC, BSD y Apache exigen conservar el aviso de copyright. Se ejecuta tras `vite build` y escribe
// `dist/licencias.txt`, que se sirve en `/licencias.txt`.
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
// Todas las dependencias de producción del proyecto: incluye las de la web, que llegan también a través de @fbd/domain y @fbd/protocol.
const salida = execSync('pnpm licenses list --prod --json', { cwd: web, encoding: 'utf8' });
const paquetes = Object.values(JSON.parse(salida))
  .flat()
  .sort((a, b) => a.name.localeCompare(b.name));

const textoLicencia = (ruta) => {
  const fichero = existsSync(ruta) && readdirSync(ruta).find((f) => /^(licen[cs]e|copying|notice)(\.|$)/i.test(f));
  return fichero ? readFileSync(join(ruta, fichero), 'utf8').trim() : null;
};

const bloques = paquetes.map((p) => {
  const textos = [...new Set(p.paths.map(textoLicencia).filter(Boolean))];
  return `${p.name} ${p.versions.join(', ')} (${p.license})\n${p.homepage ?? ''}\n\n${textos.join('\n\n') || `Licencia ${p.license}.`}`;
});
const fuentes = readFileSync(join(web, 'public', 'fuentes', 'LICENCIA'), 'utf8').trim();

writeFileSync(
  join(web, 'dist', 'licencias.txt'),
  [
    'Fútboosterdraft: licencias del software de terceros que usa el juego (web y servidor) y de sus fuentes.',
    ...bloques,
    `Fuentes Barlow y Barlow Condensed\n\n${fuentes}`,
  ].join(`\n\n${'='.repeat(80)}\n\n`) + '\n',
);
console.log(`licencias.txt: ${paquetes.length} paquetes y las fuentes`);
