// Readable English city slugs (owner request 2026-12-04). City.slug is `asciiname-cc` from GeoNames, which mixes
// English exonyms (munich-de, vienna-at, prague-cz) with German-style transliterations (zuerich-ch, koeln-de,
// duesseldorf-de). These helpers map what people type or link to (zurich-ch, cologne-de, zürich-ch, wien-at,
// muenchen-de) onto the canonical slug, which the API returns so the UI can redirect.
import { slugify } from "./http";

/**
 * Exonyms and endonyms → canonical slug, both verified against imported City rows on 2026-12-04.
 * Only used when the target slug exists, so a missing import never redirects to a 404.
 */
export const CITY_SLUG_ALIASES: Record<string, string> = {
  // English names whose canonical slug is the local name
  "cologne-de": "koeln-de",
  "ghent-be": "gent-be",
  "seville-es": "sevilla-es",
  "frankfurt-de": "frankfurt-am-main-de",
  "zurich-ch": "zuerich-ch",
  // Local names whose canonical slug is the English name
  "muenchen-de": "munich-de",
  "munchen-de": "munich-de",
  "nuernberg-de": "nuremberg-de",
  "nurnberg-de": "nuremberg-de",
  "wien-at": "vienna-at",
  "praha-cz": "prague-cz",
  "roma-it": "rome-it",
  "milano-it": "milan-it",
  "firenze-it": "florence-it",
  "genova-it": "genoa-it",
  "napoli-it": "naples-it",
  "torino-it": "turin-it",
  "kobenhavn-dk": "copenhagen-dk",
  "koebenhavn-dk": "copenhagen-dk",
  "warszawa-pl": "warsaw-pl",
  "lisboa-pt": "lisbon-pt",
  "geneve-ch": "geneva-ch",
  "genf-ch": "geneva-ch",
  "kiev-ua": "kyiv-ua",
  "bruxelles-be": "brussels-be",
  "brussel-be": "brussels-be",
  "antwerpen-be": "antwerp-be",
  "den-haag-nl": "the-hague-nl",
  "goteborg-se": "gothenburg-se",
  "goeteborg-se": "gothenburg-se",
  "athina-gr": "athens-gr",
  "bucuresti-ro": "bucharest-ro",
  "beograd-rs": "belgrade-rs",
  "moskva-ru": "moscow-ru",
  "sankt-peterburg-ru": "saint-petersburg-ru",
  "st-petersburg-ru": "saint-petersburg-ru",
  "ciudad-de-mexico-mx": "mexico-city-mx",
  "cdmx-mx": "mexico-city-mx",
};

/** Lowercase ASCII slug: strips diacritics (zürich-ch → zurich-ch) and stray characters. */
export function normalizeCitySlug(input: string) {
  return slugify(decodeURIComponent(input).replace(/ß/g, "ss"), false);
}

/** Fold German-style transliterations so zurich/zuerich, koln/koeln, dusseldorf/duesseldorf compare equal. */
export function foldTranslit(slug: string) {
  return slug.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
}

/** Split `name-cc` into the name part and a 2-letter country code (or null when there is none). */
export function splitCitySlug(slug: string): { name: string; country: string | null } {
  const m = /^(.+)-([a-z]{2})$/.exec(slug);
  return m ? { name: m[1], country: m[2].toUpperCase() } : { name: slug, country: null };
}
