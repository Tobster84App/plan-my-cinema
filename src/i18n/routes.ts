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
} as const satisfies Record<string, Record<Lang, string>>;

export type PageId = keyof typeof ROUTES;

export const path = (id: PageId, lang: Lang): string => ROUTES[id][lang];
