<?php
// Kleiner PDF-Erzeuger für Rechnungen: A4, nur die 14 Standardschriften des PDF-Formats (keine eingebetteten Dateien,
// keine fremde Bibliothek). Text wird nach Windows-1252 umgewandelt (WinAnsiEncoding: ä ö ü ß € sind enthalten).
// Rechtsbündige Beträge in Courier (alle Zeichen 0,6 × Schriftgröße breit), damit keine Zeichenbreiten-Tabelle nötig ist.
declare(strict_types=1);

final class Pdf {
  private array $seiten = [];
  private string $inhalt = '';
  private const SCHRIFTEN = ['R' => 'Helvetica', 'B' => 'Helvetica-Bold', 'M' => 'Courier', 'MB' => 'Courier-Bold'];
  public const BREITE = 595.28;  // A4 in Punkt
  public const HOEHE = 841.89;

  public function __construct(private string $titel = '', private string $autor = '') { $this->neueSeite(); }

  public function neueSeite(): void {
    if ($this->inhalt !== '') $this->seiten[] = $this->inhalt;
    $this->inhalt = ' ';
  }

  // Koordinaten in Millimetern von oben links
  private static function pt(float $mm): float { return $mm * 72 / 25.4; }
  private static function zahl(float $v): string { return rtrim(rtrim(sprintf('%.2F', $v), '0'), '.'); }
  private static function kodieren(string $s): string {
    $w = mb_convert_encoding($s, 'Windows-1252', 'UTF-8');
    return strtr($w, ['\\' => '\\\\', '(' => '\\(', ')' => '\\)', "\r" => '', "\n" => ' ']);
  }

  public function text(float $x, float $y, string $s, float $groesse = 10, string $schrift = 'R'): void {
    $this->inhalt .= sprintf("BT /%s %s Tf %s %s Td (%s) Tj ET\n", $schrift, self::zahl($groesse),
      self::zahl(self::pt($x)), self::zahl(self::HOEHE - self::pt($y)), self::kodieren($s));
  }

  // Rechtsbündig mit rechter Kante bei $x (nur Courier: feste Zeichenbreite)
  public function textRechts(float $x, float $y, string $s, float $groesse = 10, bool $fett = false): void {
    $breiteMm = mb_strlen($s) * 0.6 * $groesse * 25.4 / 72;
    $this->text($x - $breiteMm, $y, $s, $groesse, $fett ? 'MB' : 'M');
  }

  public function linie(float $x1, float $y1, float $x2, float $y2, float $staerke = 0.5): void {
    $this->inhalt .= sprintf("%s w %s %s m %s %s l S\n", self::zahl($staerke), self::zahl(self::pt($x1)), self::zahl(self::HOEHE - self::pt($y1)),
      self::zahl(self::pt($x2)), self::zahl(self::HOEHE - self::pt($y2)));
  }

  public function ausgabe(): string {
    $seiten = [...$this->seiten, $this->inhalt];
    $obj = [];                       // Objektnummer => Inhalt
    $obj[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    $fontNr = [];
    $n = 3;
    foreach (self::SCHRIFTEN as $kurz => $name) {
      $fontNr[$kurz] = $n;
      $obj[$n++] = "<< /Type /Font /Subtype /Type1 /BaseFont /$name /Encoding /WinAnsiEncoding >>";
    }
    $res = '<< /Font << ' . implode(' ', array_map(fn($k) => "/$k {$fontNr[$k]} 0 R", array_keys(self::SCHRIFTEN))) . ' >> >>';
    $kids = [];
    foreach ($seiten as $s) {
      $inhaltNr = $n++;
      $obj[$inhaltNr] = '<< /Length ' . strlen($s) . " >>\nstream\n$s\nendstream";
      $seiteNr = $n++;
      $obj[$seiteNr] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' . self::zahl(self::BREITE) . ' ' . self::zahl(self::HOEHE) . "] /Resources $res /Contents $inhaltNr 0 R >>";
      $kids[] = "$seiteNr 0 R";
    }
    $obj[2] = '<< /Type /Pages /Kids [' . implode(' ', $kids) . '] /Count ' . count($kids) . ' >>';
    $infoNr = $n++;
    $obj[$infoNr] = '<< /Title (' . self::kodieren($this->titel) . ') /Author (' . self::kodieren($this->autor) . ') /Producer (Plan My Cinema) >>';
    ksort($obj);
    $out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
    $pos = [];
    foreach ($obj as $nr => $o) { $pos[$nr] = strlen($out); $out .= "$nr 0 obj\n$o\nendobj\n"; }
    $xref = strlen($out);
    $out .= "xref\n0 " . ($n) . "\n0000000000 65535 f \n";
    for ($i = 1; $i < $n; $i++) $out .= sprintf("%010d 00000 n \n", $pos[$i]);
    $out .= "trailer\n<< /Size $n /Root 1 0 R /Info $infoNr 0 R >>\nstartxref\n$xref\n%%EOF\n";
    return $out;
  }
}
