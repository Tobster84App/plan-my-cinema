<?php
// Texte der E-Mails (Deutsch und Englisch). Platzhalter in {geschweiften Klammern}.
return [
  'de' => [
    'bestaetigen_betreff' => 'Bitte bestätige deine E-Mail-Adresse',
    'bestaetigen_text' => "Hallo {name},\n\ndanke für dein Konto bei Plan My Cinema Pro. Bitte bestätige deine E-Mail-Adresse mit diesem Link (48 Stunden gültig):\n\n{link}\n\nDas Konto kostet nichts. Bezahlt wird erst, wenn du Pro bestellst.\n\nWenn du kein Konto angelegt hast, ignoriere diese E-Mail einfach.\n\nViele Grüße\nPlan My Cinema",
    'vorhanden_betreff' => 'Dein Konto bei Plan My Cinema Pro',
    'vorhanden_text' => "Hallo,\n\nfür diese E-Mail-Adresse gibt es schon ein Konto. Falls du dein Passwort vergessen hast, kannst du es hier neu setzen:\n\n{link}\n\nViele Grüße\nPlan My Cinema",
    'passwort_betreff' => 'Neues Passwort für Plan My Cinema Pro',
    'passwort_text' => "Hallo,\n\nmit diesem Link setzt du ein neues Passwort (1 Stunde gültig):\n\n{link}\n\nWenn du das nicht angefordert hast, ignoriere diese E-Mail. Dein bisheriges Passwort bleibt gültig.\n\nViele Grüße\nPlan My Cinema",
    'freigeschaltet_betreff' => 'Plan My Cinema Pro ist freigeschaltet',
    'freigeschaltet_text' => "Hallo {name},\n\ndein Pro-Zugang ist freigeschaltet bis {bis}.\nAnmelden: {link}\n\nViele Grüße\nPlan My Cinema",
    'frei_warnung_betreff' => 'Dein Konto bei Plan My Cinema Pro wird bald gelöscht',
    'frei_warnung_text' => "Hallo {name},\n\ndu hast dich seit fast einem Jahr nicht angemeldet. Konten ohne Pro löschen wir nach 12 Monaten ohne Anmeldung, deins am {datum}.\n\nWenn du es behalten möchtest, melde dich einfach an:\n{link}\n\nViele Grüße\nPlan My Cinema",
    'geloescht_betreff' => 'Dein Konto bei Plan My Cinema Pro ist gelöscht',
    'geloescht_text' => "Hallo {name},\n\ndein Konto und alle gespeicherten Räume sind gelöscht. Rechnungen bewahren wir auf, solange das Gesetz es verlangt.\n\nViele Grüße\nPlan My Cinema",
  ],
  'en' => [
    'bestaetigen_betreff' => 'Please confirm your email address',
    'bestaetigen_text' => "Hi {name},\n\nthanks for creating a Plan My Cinema Pro account. Please confirm your email address with this link (valid for 48 hours):\n\n{link}\n\nThe account itself is free. You only pay once you order Pro.\n\nIf you didn't create an account, just ignore this email.\n\nBest regards\nPlan My Cinema",
    'vorhanden_betreff' => 'Your Plan My Cinema Pro account',
    'vorhanden_text' => "Hi,\n\nthere is already an account for this email address. If you forgot your password, you can set a new one here:\n\n{link}\n\nBest regards\nPlan My Cinema",
    'passwort_betreff' => 'New password for Plan My Cinema Pro',
    'passwort_text' => "Hi,\n\nuse this link to set a new password (valid for 1 hour):\n\n{link}\n\nIf you didn't ask for this, ignore this email. Your current password stays valid.\n\nBest regards\nPlan My Cinema",
    'freigeschaltet_betreff' => 'Plan My Cinema Pro is active',
    'freigeschaltet_text' => "Hi {name},\n\nyour Pro access is active until {bis}.\nSign in: {link}\n\nBest regards\nPlan My Cinema",
    'frei_warnung_betreff' => 'Your Plan My Cinema Pro account will be deleted soon',
    'frei_warnung_text' => "Hi {name},\n\nyou haven't signed in for almost a year. We delete accounts without Pro after 12 months without a sign-in; yours on {datum}.\n\nTo keep it, just sign in:\n{link}\n\nBest regards\nPlan My Cinema",
    'geloescht_betreff' => 'Your Plan My Cinema Pro account has been deleted',
    'geloescht_text' => "Hi {name},\n\nyour account and all saved rooms have been deleted. We keep invoices for as long as the law requires.\n\nBest regards\nPlan My Cinema",
  ],
  // Nur an den Inhaber, immer Deutsch
  'admin' => [
    'admin_neu_betreff' => 'Pro: neues Konto bestätigt ({email})',
    'admin_neu_text' => "Neues bestätigtes Konto (noch keine Bestellung):\n\nName: {name}\nFirma: {firma}\nE-Mail: {email}\n\nVerwaltung: {link}",
    'admin_geloescht_betreff' => 'Pro: Konto gelöscht ({email})',
    'admin_geloescht_text' => "{name} ({email}) hat das Konto selbst gelöscht.\n\nVerwaltung: {link}",
    'admin_tag_betreff' => 'Pro: tägliche Aufgaben ({datum})',
    'admin_tag_text' => "Erledigt am {datum}:\n\n{liste}\n\nVerwaltung: {link}",
  ],
];
