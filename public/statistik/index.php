<?php
// Plan My Cinema – Auswertung des Seitenzählers. Nur mit Passwort (GitHub-Secret STATS_PASSWORD, beim Deploy als Hash in config.php).
// Kein Cookie, keine Sitzung: Das Passwort wird bei jedem Aufruf per Formular geprüft.
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
date_default_timezone_set('Europe/Berlin');
$cfg = is_file(__DIR__ . '/config.php') ? require __DIR__ . '/config.php' : null;
$ok = false;
if (is_array($cfg) && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
  $pw = (string) ($_POST['pw'] ?? '');
  $ok = hash_equals($cfg['hash'], hash_pbkdf2('sha256', $pw, $cfg['salt'], (int) $cfg['iter'], 64));
  if (!$ok) usleep(800000); // Raten bremsen
}
function h($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
?><!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>Statistik · Plan My Cinema</title>
<style>
:root{--bg:#0d0f14;--panel:#151922;--line:#262c3a;--fg:#e9e6df;--muted:#959bab;--beam:#f2b544;color-scheme:dark}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:16px}
main{max-width:760px;margin:0 auto}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 8px;color:var(--beam)}
p.m{color:var(--muted);margin:0 0 12px;font-size:13px}table{border-collapse:collapse;width:100%;font-size:14px}
th,td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
.bar{height:10px;background:var(--beam);border-radius:3px;min-width:1px}.wrap{overflow-x:auto}
input,button{font:inherit;padding:9px 12px;border-radius:7px;border:1px solid #3a4256;background:var(--panel);color:var(--fg)}button{cursor:pointer}
.err{color:#e8766b}
</style></head><body><main>
<h1>Seitenaufrufe</h1>
<?php if (!is_array($cfg)): ?>
  <p class="err">Noch kein Passwort eingerichtet: GitHub → Settings → Secrets → Actions → <code>STATS_PASSWORD</code> anlegen, dann neu deployen.</p>
<?php elseif (!$ok): ?>
  <?php if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST'): ?><p class="err">Passwort falsch.</p><?php endif; ?>
  <form method="post" autocomplete="on">
    <input type="text" name="u" value="statistik" autocomplete="username" hidden>
    <input type="password" name="pw" autocomplete="current-password" placeholder="Passwort" required autofocus>
    <button type="submit">Anzeigen</button>
  </form>
<?php else:
  $data = [];
  foreach (glob(dirname(__DIR__) . '/_stats/*.json') ?: [] as $f) {
    $d = json_decode((string) file_get_contents($f), true);
    if (is_array($d)) foreach ($d as $day => $pages) foreach ($pages as $p => $n) $data[$day][$p] = ($data[$day][$p] ?? 0) + (int) $n;
  }
  $today = date('Y-m-d');
  // Erster gezählter Tag: davor gibt es keine Daten, diese Tage werden nicht angezeigt
  $first = $data ? min(array_keys($data)) : $today;
  $days = []; for ($i = 29; $i >= 0; $i--) { $day = date('Y-m-d', strtotime("-$i days")); if ($day >= $first) $days[] = $day; }
  $sumDays = function (array $list) use ($data) { $t = []; foreach ($list as $day) foreach ($data[$day] ?? [] as $p => $n) $t[$p] = ($t[$p] ?? 0) + $n; return $t; };
  $t1 = $sumDays([$today]); $t7 = $sumDays(array_slice($days, -7)); $t30 = $sumDays($days); $tAll = $sumDays(array_keys($data));
  arsort($tAll);
  $daily = array_map(fn($day) => array_sum($data[$day] ?? []), $days);
  $max = max(1, ...$daily);
  $span = count($days);
?>
  <p class="m"><strong>Gezählt wird seit <?= h(date('d.m.Y', strtotime($first))) ?>.</strong> Davor gibt es keine Daten.</p>
  <p class="m">Gezählt wird jeder Seitenaufruf im Browser; die meisten Bots zählen nicht mit. Keine Personen, keine IP-Adressen. Deine eigenen Aufrufe zählen ab jetzt in diesem Browser nicht mehr mit.</p>
  <h2>Summe</h2>
  <table><tr><th>Heute</th><th>7 Tage</th><th>30 Tage</th><th>Gesamt</th></tr>
  <tr><td class="n"><?= array_sum($t1) ?></td><td class="n"><?= array_sum($t7) ?></td><td class="n"><?= array_sum($t30) ?></td><td class="n"><?= array_sum($tAll) ?></td></tr></table>
  <h2>Je Seite</h2>
  <div class="wrap"><table><tr><th>Seite</th><th class="n">Heute</th><th class="n">7 Tage</th><th class="n">30 Tage</th><th class="n">Gesamt</th></tr>
  <?php foreach ($tAll as $p => $n): ?>
    <tr><td><?= h($p) ?></td><td class="n"><?= $t1[$p] ?? 0 ?></td><td class="n"><?= $t7[$p] ?? 0 ?></td><td class="n"><?= $t30[$p] ?? 0 ?></td><td class="n"><?= $n ?></td></tr>
  <?php endforeach; if (!$tAll): ?><tr><td colspan="5">Noch keine Aufrufe.</td></tr><?php endif; ?>
  </table></div>
  <h2><?= $span < 30 ? 'Seit Beginn' : 'Letzte 30 Tage' ?></h2>
  <div class="wrap"><table><tr><th>Tag</th><th class="n">Aufrufe</th><th style="width:50%"></th></tr>
  <?php foreach (array_reverse($days, true) as $i => $day): ?>
    <tr><td><?= h(date('d.m.', strtotime($day))) ?></td><td class="n"><?= $daily[$i] ?></td><td><div class="bar" style="width:<?= round($daily[$i] / $max * 100, 1) ?>%"></div></td></tr>
  <?php endforeach; ?>
  </table></div>
  <script>try { localStorage.setItem('pmc-nocount', '1'); } catch (e) {}</script>
<?php endif; ?>
</main></body></html>
