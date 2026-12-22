<?php
// Kleiner PDF-Erzeuger für Rechnungen: A4, nur die 14 Standardschriften des PDF-Formats (keine eingebetteten Dateien,
// keine fremde Bibliothek). Text wird nach Windows-1252 umgewandelt (WinAnsiEncoding: ä ö ü ß € sind enthalten).
// Rechtsbündige Beträge in Helvetica: Breiten der dafür nötigen Zeichen aus den Standard-Schriftmetriken (AFM, 1/1000 em);
// Ziffern, Komma, Punkt, Leerzeichen, €, Minus und % sind in Helvetica und Helvetica-Bold gleich breit. Bilder nur als JPEG.
declare(strict_types=1);

final class Pdf {
  private array $seiten = [];
  private string $inhalt = '';
  private array $bilder = [];   // Name => ['daten', 'b', 'h']
  private const BREITEN = ['0' => 556, '1' => 556, '2' => 556, '3' => 556, '4' => 556, '5' => 556, '6' => 556, '7' => 556, '8' => 556, '9' => 556,
    ',' => 278, '.' => 278, ' ' => 278, '€' => 556, '-' => 333, '%' => 889];
  // Kleinbuchstaben und einige Großbuchstaben für rechtsbündige Spaltenköpfe (Helvetica bzw. Helvetica-Bold)
  private const BUCHSTABEN = [
    'R' => ['a' => 556, 'b' => 556, 'c' => 500, 'd' => 556, 'e' => 556, 'f' => 278, 'g' => 556, 'h' => 556, 'i' => 222, 'j' => 222, 'k' => 500, 'l' => 222, 'm' => 833,
            'n' => 556, 'o' => 556, 'p' => 556, 'q' => 556, 'r' => 333, 's' => 500, 't' => 278, 'u' => 556, 'v' => 500, 'w' => 722, 'x' => 500, 'y' => 500, 'z' => 500,
            'E' => 667, 'G' => 778, 'N' => 722, 'S' => 667],
    'B' => ['a' => 556, 'b' => 611, 'c' => 556, 'd' => 611, 'e' => 556, 'f' => 333, 'g' => 611, 'h' => 611, 'i' => 278, 'j' => 278, 'k' => 556, 'l' => 278, 'm' => 889,
            'n' => 611, 'o' => 611, 'p' => 611, 'q' => 611, 'r' => 389, 's' => 556, 't' => 333, 'u' => 611, 'v' => 556, 'w' => 778, 'x' => 556, 'y' => 556, 'z' => 500,
            'E' => 667, 'G' => 778, 'N' => 722, 'S' => 667],
  ];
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

  // Rechtsbündig mit rechter Kante bei $x (nur für Beträge: Ziffern , . € - % und Leerzeichen; andere Zeichen geschätzt)
  public function textRechts(float $x, float $y, string $s, float $groesse = 10, bool $fett = false): void {
    $einheiten = 0;
    foreach (mb_str_split($s) as $z) $einheiten += self::BREITEN[$z] ?? self::BUCHSTABEN[$fett ? 'B' : 'R'][$z] ?? 556;
    $this->text($x - $einheiten / 1000 * $groesse * 25.4 / 72, $y, $s, $groesse, $fett ? 'B' : 'R');
  }

  // Farbe für folgenden Text und Flächen (#RRGGBB)
  public function farbe(string $hex): void { $this->inhalt .= self::rgb($hex) . " rg\n"; }
  private static function rgb(string $hex): string {
    $h = ltrim($hex, '#');
    return implode(' ', array_map(fn($i) => self::zahl(hexdec(substr($h, $i, 2)) / 255), [0, 2, 4]));
  }

  // gefülltes Rechteck (mm, von oben links)
  public function flaeche(float $x, float $y, float $b, float $h, string $hex): void {
    $this->inhalt .= sprintf("q %s rg %s %s %s %s re f Q\n", self::rgb($hex), self::zahl(self::pt($x)), self::zahl(self::HOEHE - self::pt($y + $h)),
      self::zahl(self::pt($b)), self::zahl(self::pt($h)));
  }

  // JPEG-Bild mit Breite $b (mm), Höhe aus dem Seitenverhältnis
  public function bild(string $jpeg, float $x, float $y, float $b): float {
    $info = getimagesizefromstring($jpeg);
    if (!$info || $info[2] !== IMAGETYPE_JPEG) throw new InvalidArgumentException('nur JPEG');
    $name = 'I' . (count($this->bilder) + 1);
    $this->bilder[$name] = ['daten' => $jpeg, 'b' => $info[0], 'h' => $info[1], 'k' => ($info['channels'] ?? 3) === 4 ? 'DeviceCMYK' : (($info['channels'] ?? 3) === 1 ? 'DeviceGray' : 'DeviceRGB')];
    $h = $b * $info[1] / $info[0];
    $this->inhalt .= sprintf("q %s 0 0 %s %s %s cm /%s Do Q\n", self::zahl(self::pt($b)), self::zahl(self::pt($h)), self::zahl(self::pt($x)),
      self::zahl(self::HOEHE - self::pt($y + $h)), $name);
    return $h;
  }

  public function linie(float $x1, float $y1, float $x2, float $y2, float $staerke = 0.5, string $hex = '#000000'): void {
    $this->inhalt .= sprintf("q %s RG %s w %s %s m %s %s l S Q\n", self::rgb($hex), self::zahl($staerke), self::zahl(self::pt($x1)), self::zahl(self::HOEHE - self::pt($y1)),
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
    $xo = [];
    foreach ($this->bilder as $name => $bd) {
      $xo[] = "/$name $n 0 R";
      $obj[$n++] = "<< /Type /XObject /Subtype /Image /Width {$bd['b']} /Height {$bd['h']} /ColorSpace /{$bd['k']} /BitsPerComponent 8 /Filter /DCTDecode /Length "
        . strlen($bd['daten']) . " >>\nstream\n{$bd['daten']}\nendstream";
    }
    $res = '<< /Font << ' . implode(' ', array_map(fn($k) => "/$k {$fontNr[$k]} 0 R", array_keys(self::SCHRIFTEN))) . ' >>'
      . ($xo ? ' /XObject << ' . implode(' ', $xo) . ' >>' : '') . ' >>';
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
