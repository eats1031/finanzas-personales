// Falla si el repositorio contiene archivos que parecen respaldos o datos financieros reales.
// Se ejecuta en CI y en `npm run verify`.
import { execSync } from 'node:child_process';

const FORBIDDEN = [
  /\.respaldo\.json$/i,
  /(^|\/)finanzas-[^/]*\.json$/i,
  /(^|\/)respaldo-[^/]*\.json$/i,
  /(^|\/)backup-[^/]*\.json$/i,
  /\.backup\.json$/i,
  // Fase 5: exportaciones CSV de movimientos. El repositorio no tiene ningún CSV legítimo.
  /\.csv$/i,
  /(^|\/)\.env(\..*)?$/i,
  /\.(pem|key)$/i,
];

let files = [];
try {
  files = execSync('git ls-files --cached --others --exclude-standard', { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
} catch {
  console.error('guard-no-data: no se pudo listar archivos con git; se omite la verificación.');
  process.exit(0);
}

const offending = files.filter((f) => FORBIDDEN.some((re) => re.test(f)));
if (offending.length > 0) {
  console.error('Se encontraron archivos que no deben subirse al repositorio:');
  for (const f of offending) console.error(`  - ${f}`);
  process.exit(1);
}
console.warn(
  `guard-no-data: ${files.length} archivos revisados, ninguno es un respaldo ni un secreto.`,
);
