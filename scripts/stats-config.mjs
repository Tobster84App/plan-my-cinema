// Schreibt dist/statistik/config.php mit dem Hash des Statistik-Passworts (GitHub-Secret STATS_PASSWORD).
// Das Passwort selbst landet nirgends; gespeichert werden nur Salz, Iterationen und PBKDF2-SHA256-Hash.
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const out = new URL('../dist/statistik/config.php', import.meta.url);
const pw = process.env.STATS_PASSWORD ?? '';
if (!pw) {
  writeFileSync(out, '<?php\n// Kein Passwort gesetzt (Secret STATS_PASSWORD fehlt): Auswertung gesperrt.\nreturn null;\n');
  console.log('STATS_PASSWORD fehlt – Statistik bleibt gesperrt.');
} else {
  const salt = randomBytes(16).toString('hex');
  const iter = 210000;
  const hash = pbkdf2Sync(pw, salt, iter, 32, 'sha256').toString('hex');
  writeFileSync(out, `<?php\nreturn ['salt' => '${salt}', 'iter' => ${iter}, 'hash' => '${hash}'];\n`);
  console.log('Statistik-Passwort als Hash eingebaut.');
}
