import { describe, expect, it } from 'vitest';
import { COUNT_PATHS, GET } from '../src/pages/z.php.ts';
import { ROUTES } from '../src/i18n/routes';

describe('Anonymer Seitenzähler', () => {
  it('zählt genau die bekannten Seiten (DE + EN) und die 404-Seite', () => {
    expect(COUNT_PATHS).toHaveLength(Object.keys(ROUTES).length * 2 + 1);
    expect(COUNT_PATHS).toContain('/de/lautsprecher/');
    expect(COUNT_PATHS).toContain('/404');
  });
  it('PHP speichert keine IP-Adresse und setzt kein Cookie', async () => {
    const php = await GET().text();
    expect(php).not.toMatch(/REMOTE_ADDR|HTTP_X_FORWARDED_FOR|setcookie|session_start/);
    expect(php).toContain("'/de/rechenwege-quellen/' => true");
  });
});
