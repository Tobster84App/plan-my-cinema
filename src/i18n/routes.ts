/** Seiten mit übersetzten Slugs. Schlüssel = interne Seiten-ID. */
import type { Lang } from '../lib/format';

export const LANGS: Lang[] = ['de', 'en'];
export const DEFAULT_LANG: Lang = 'de';

export const ROUTES = {
  home: { de: '/de/', en: '/en/' },
  wizard: { de: '/de/kino-planen/', en: '/en/plan-your-cinema/' },
  screen: { de: '/de/leinwand-projektion/', en: '/en/screen-projection/' },
  modes: { de: '/de/raummoden/', en: '/en/room-modes/' },
  speakers: { de: '/de/lautsprecher/', en: '/en/speaker-layout/' },
  levels: { de: '/de/pegel-verstaerker/', en: '/en/spl-amplifier/' },
  about: { de: '/de/ueber-das-projekt/', en: '/en/about/' },
  methods: { de: '/de/rechenwege-quellen/', en: '/en/methods-sources/' },
  imprint: { de: '/de/impressum/', en: '/en/legal-notice/' },
  privacy: { de: '/de/datenschutz/', en: '/en/privacy/' },
  contact: { de: '/de/kontakt/', en: '/en/contact/' },
  licenses: { de: '/de/lizenzen/', en: '/en/licenses/' },
  // Plan My Cinema Pro: nicht verlinkt, noindex, nicht in der Sitemap (bis zum Go-live)
  proLogin: { de: '/de/pro/anmelden/', en: '/en/pro/sign-in/' },
  proRegister: { de: '/de/pro/konto-anlegen/', en: '/en/pro/create-account/' },
  proConfirm: { de: '/de/pro/bestaetigen/', en: '/en/pro/confirm/' },
  proPassword: { de: '/de/pro/passwort/', en: '/en/pro/password/' },
  proRooms: { de: '/de/pro/raeume/', en: '/en/pro/rooms/' },
  proAccount: { de: '/de/pro/konto/', en: '/en/pro/account/' },
  proAdmin: { de: '/de/pro/verwaltung/', en: '/en/pro/admin/' },
  proCompare: { de: '/de/pro/vergleich/', en: '/en/pro/compare/' },
  proReport: { de: '/de/pro/bericht/', en: '/en/pro/report/' },
  proOrder: { de: '/de/pro/bestellen/', en: '/en/pro/order/' },
  proTerms: { de: '/de/pro/nutzungsbedingungen/', en: '/en/pro/terms/' },
  proWithdrawal: { de: '/de/pro/widerrufsbelehrung/', en: '/en/pro/withdrawal-policy/' },
  proCancel: { de: '/de/pro/kuendigen/', en: '/en/pro/cancel/' },
  proRevoke: { de: '/de/pro/widerrufen/', en: '/en/pro/withdraw/' },
} as const satisfies Record<string, Record<Lang, string>>;

export type PageId = keyof typeof ROUTES;

export const path = (id: PageId, lang: Lang): string => ROUTES[id][lang];

/** Seiten von Plan My Cinema Pro (noindex, nicht in der Sitemap). */
export const PRO_PAGES = new Set<PageId>(['proLogin', 'proRegister', 'proConfirm', 'proPassword', 'proRooms', 'proAccount', 'proAdmin', 'proCompare', 'proReport', 'proOrder',
  'proTerms', 'proWithdrawal', 'proCancel', 'proRevoke']);

/** Links „Verträge hier kündigen“ (§ 312k BGB) und „Vertrag widerrufen“ im Seitenfuß. Beim Go-live von Pro auf true setzen. */
export const PRO_VERTRAEGE_IM_FUSS = false;
