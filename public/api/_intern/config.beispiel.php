<?php
// Vorlage. Die echte config.php wird beim Deploy aus GitHub-Secrets erzeugt, liegt nur auf dem Server und nie im Git oder im Drive.
return [
  'db_dsn'      => 'mysql:host=localhost;dbname=DATENBANK;charset=utf8mb4',
  'db_user'     => 'BENUTZER',
  'db_pass'     => 'PASSWORT',
  'site_url'    => 'https://plan-my-cinema.com',
  'admin_email' => 'ADRESSE-DES-INHABERS',     // dieses Konto wird über „Passwort vergessen“ als Verwalter angelegt
  'mail_von'    => 'noreply@plan-my-cinema.com',
  'mail_name'   => 'Plan My Cinema',
  'mail_admin'  => 'ADRESSE-DES-INHABERS',     // Benachrichtigungen (neue Konten, Bestellungen, tägliche Aufgaben)
  'mail_modus'  => 'mail',                    // 'mail' = PHP mail() des Hosters, 'datei' = nur in Datei schreiben (Tests)
  'mail_datei'  => null,
  'cron_schluessel' => 'MINDESTENS-32-ZUFAELLIGE-ZEICHEN', // für /api/cron.php?k=…
  'registrierung' => false,                   // true erst nach Rechtsprüfung und „los“ des Inhabers
  'sicherung_ordner' => null,                 // Standard: api/_intern/sicherungen (von außen gesperrt)
  // Bestellung und Rechnung (beim Deploy aus den Secrets PRO_PREIS_CENT, PRO_STEUERNUMMER, PRO_USTID, PRO_IBAN, PRO_BIC, PRO_BANK)
  'rechnung' => [
    'offen' => false,                         // true erst nach Rechtsprüfung und „los“ des Inhabers
    'preis_brutto_cent' => null,              // z. B. 11900 = 119,00 € inkl. 19 % USt
    'ust_satz' => 19,
    'steuernummer' => '', 'ustid' => '',      // mindestens eins davon
    'iban' => '', 'bic' => '', 'bank' => '',
    'zahlungsziel_tage' => 14,
  ],
];
