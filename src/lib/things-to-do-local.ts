// City guides in the language people there search in: /fr/sortir/<city>, /de/veranstaltungen/<city> and
// /es/que-hacer/<city>, each with "today", "this weekend" and topic pages. Same events and limits as /things-to-do
// (things-to-do.ts), so a local page exists exactly where the English one is good enough to be indexed.
// Client-safe: no database.
import { INDEX_MIN_ITEMS, TONIGHT, TOPICS, WEEKEND, topicBySlug } from "@/lib/things-to-do";

export type Lang = "fr" | "de" | "es";
export const LANGS: Lang[] = ["fr", "de", "es"];

const COUNTRY_LANG: Record<string, Lang> = { FR: "fr", MC: "fr", RE: "fr", GP: "fr", MQ: "fr", GF: "fr", YT: "fr", DE: "de", AT: "de", LI: "de", ES: "es" };
/** Switzerland by city, because the country has several languages. */
const SWISS_FRENCH = new Set(["geneva-ch", "geneve-ch", "lausanne-ch", "nyon-ch", "fribourg-ch", "neuchatel-ch", "montreux-ch", "vevey-ch", "sion-ch"]);
const SWISS_GERMAN = new Set(["zurich-ch", "zuerich-ch", "basel-ch", "bern-ch", "luzern-ch", "lucerne-ch", "winterthur-ch", "sankt-gallen-ch"]);

export function cityLang(city: { slug: string; countryCode: string }): Lang | null {
  if (SWISS_FRENCH.has(city.slug)) return "fr";
  if (SWISS_GERMAN.has(city.slug)) return "de";
  return COUNTRY_LANG[city.countryCode] ?? null;
}

/** Names people use themselves, where our list has the English one. */
const LOCAL_NAME: Record<Lang, Record<string, string>> = {
  fr: { Geneva: "Genève" },
  de: { Munich: "München", Vienna: "Wien", Cologne: "Köln", Nuremberg: "Nürnberg", Hanover: "Hannover", Zurich: "Zürich", Lucerne: "Luzern", Brunswick: "Braunschweig" },
  es: { Seville: "Sevilla", Cordoba: "Córdoba", "San Sebastian": "San Sebastián", "A Coruna": "A Coruña" },
};
export const localName = (lang: Lang, name: string) => LOCAL_NAME[lang][name] ?? name;

/** "à Nantes", "au Mans", "aux Sables-d'Olonne", "à La Rochelle". */
function frAt(name: string) {
  if (/^Le /.test(name)) return `au ${name.slice(3)}`;
  if (/^Les /.test(name)) return `aux ${name.slice(4)}`;
  return `à ${name}`;
}
export const inCity = (lang: Lang, name: string) => (lang === "fr" ? frAt(name) : lang === "de" ? `in ${name}` : `en ${name}`);

type TopicText = { slug: string; label: string; noun: string };
type Text = {
  locale: string;
  base: string;
  language: string;
  hub: string;
  hubIntro: string;
  hubTitle: string;
  hubDescription: string;
  today: string;
  weekend: string;
  /** Short link words. */
  week: string;
  todayShort: string;
  weekendShort: string;
  heading: (at: string) => { week: string; today: string; weekend: string };
  title: (at: string, name: string, dates: string) => { week: string[]; today: string[]; weekend: string[] };
  events: [one: string, many: string];
  intro: (p: { n: string; noun: string; at: string; dates: string; venues: number }) => string;
  starts: (today: number, weekend: number) => string;
  free: (n: number) => string;
  busiest: string;
  sections: Record<"today" | "weekend" | "next-7-days" | "later" | "ongoing", string>;
  empty: string;
  join: { title: string; body: string; join: string; login: string };
  all: (at: string) => string;
  more: (at: string) => string;
  nearby: string;
  english: string;
  addEvent: string;
  addEventText: string;
  home: string;
  allDay: string;
  noTime: string;
  topicsNav: string;
  breadcrumb: string;
  description: (p: { n: string; noun: string; at: string; dates: string; first: string | null }) => string;
  topics: Record<string, TopicText>;
};

export const TEXT: Record<Lang, Text> = {
  fr: {
    join: { title: "Rejoignez Meet-Date-Party, c'est gratuit", body: "Voyez qui y va, recevez des rappels et rencontrez des personnes qui vont aux mêmes sorties.", join: "S'inscrire", login: "Se connecter" },
    locale: "fr-FR",
    base: "/fr/sortir",
    language: "Français",
    hub: "Que faire près de chez vous",
    hubTitle: "Que faire aujourd'hui et ce week-end, ville par ville",
    hubDescription: "Concerts, fêtes, expositions, spectacles et sorties gratuites : les événements de la semaine, ville par ville.",
    hubIntro: "Choisissez une ville pour voir les sorties d'aujourd'hui, du week-end et des prochains jours.",
    today: "aujourd-hui",
    weekend: "ce-week-end",
    week: "Cette semaine",
    todayShort: "Aujourd'hui",
    weekendShort: "Ce week-end",
    heading: (at) => ({ week: `Que faire ${at} cette semaine\u00a0?`, today: `Que faire ${at} aujourd'hui\u00a0?`, weekend: `Que faire ${at} ce week-end\u00a0?` }),
    title: (at, name, d) => ({
      week: [`Que faire ${at} cette semaine\u00a0? (${d})`, `Que faire ${at} cette semaine\u00a0?`, `Sortir ${at}`],
      today: [`Que faire ${at} aujourd'hui et ce soir\u00a0?`, `Que faire ${at} aujourd'hui\u00a0?`, `Aujourd'hui ${at}`],
      weekend: [`Que faire ${at} ce week-end\u00a0? (${d})`, `Que faire ${at} ce week-end\u00a0?`, `Ce week-end ${at}`],
    }),
    events: ["événement", "événements"],
    intro: ({ n, noun, at, dates, venues }) => `${n} ${noun} ${at}, ${dates}${venues > 1 ? `, dans ${venues} lieux` : ""}.`,
    starts: (t, w) => [t ? `${t} aujourd'hui` : "", w ? `${w} ce week-end` : ""].filter(Boolean).join(" et ") + ".",
    free: (n) => (n === 1 ? "Une sortie est gratuite." : `${n} sorties sont gratuites.`),
    busiest: "Lieux avec le plus d'événements",
    sections: { today: "Aujourd'hui", weekend: "Ce week-end", "next-7-days": "Dans les 7 prochains jours", later: "Plus tard ce mois-ci", ongoing: "En cours" },
    empty: "Rien n'est encore annoncé ici.",
    all: (at) => `Tous les événements ${at}`,
    more: (at) => `Plus d'idées ${at}`,
    nearby: "Dans les villes voisines",
    english: "Voir cette page en anglais",
    addEvent: "Annoncer un événement",
    addEventText: "Vous organisez quelque chose\u00a0? L'annonce est gratuite.",
    home: "Accueil",
    allDay: "Toute la journée",
    noTime: "Heure non précisée",
    topicsNav: "Thèmes",
    breadcrumb: "Fil d'Ariane",
    description: ({ n, noun, at, dates, first }) => `${n} ${noun} ${at}, ${dates}${first ? `, dont ${first}` : ""}. Dates, lieux et personnes avec qui sortir.`,
    topics: {
      concerts: { slug: "concerts", label: "Concerts", noun: "concerts" },
      nightlife: { slug: "soirees", label: "Soirées", noun: "soirées et fêtes" },
      comedy: { slug: "humour", label: "Spectacles d'humour", noun: "spectacles d'humour" },
      theatre: { slug: "theatre-danse", label: "Théâtre et danse", noun: "spectacles de théâtre et de danse" },
      festivals: { slug: "festivals", label: "Festivals", noun: "festivals et fêtes populaires" },
      "food-drink": { slug: "gastronomie", label: "Gastronomie", noun: "événements gourmands" },
      art: { slug: "expositions", label: "Expositions", noun: "expositions" },
      film: { slug: "cinema", label: "Cinéma", noun: "séances et projections" },
      sports: { slug: "sport", label: "Sport", noun: "événements sportifs" },
      workshops: { slug: "ateliers", label: "Ateliers et stages", noun: "ateliers et stages" },
      family: { slug: "enfants", label: "Sorties en famille", noun: "sorties avec les enfants" },
      tech: { slug: "tech", label: "Tech et start-up", noun: "événements tech et professionnels" },
      community: { slug: "rencontres", label: "Rencontres et vie locale", noun: "rencontres et événements locaux" },
      lgbtq: { slug: "lgbtq", label: "LGBTQ+", noun: "événements LGBTQ+" },
      singles: { slug: "celibataires", label: "Soirées célibataires", noun: "soirées pour célibataires" },
      free: { slug: "gratuit", label: "Sorties gratuites", noun: "sorties gratuites" },
    },
  },
  de: {
    join: { title: "Mach mit bei Meet-Date-Party, kostenlos", body: "Sieh, wer hingeht, lass dich erinnern und triff Leute, die zu denselben Veranstaltungen gehen.", join: "Kostenlos mitmachen", login: "Anmelden" },
    locale: "de-DE",
    base: "/de/veranstaltungen",
    language: "Deutsch",
    hub: "Veranstaltungen in deiner Stadt",
    hubTitle: "Veranstaltungen heute und am Wochenende, Stadt für Stadt",
    hubDescription: "Konzerte, Partys, Ausstellungen, Theater und kostenlose Events: was diese Woche los ist, Stadt für Stadt.",
    hubIntro: "Wähle eine Stadt und sieh, was heute, am Wochenende und in den nächsten Tagen los ist.",
    today: "heute",
    weekend: "wochenende",
    week: "Diese Woche",
    todayShort: "Heute",
    weekendShort: "Am Wochenende",
    heading: (at) => ({ week: `Veranstaltungen ${at} diese Woche`, today: `Veranstaltungen ${at} heute`, weekend: `Veranstaltungen ${at} am Wochenende` }),
    title: (at, name, d) => ({
      week: [`Veranstaltungen ${at} diese Woche (${d})`, `Veranstaltungen ${at} diese Woche`, `Was ist los ${at}?`],
      today: [`Veranstaltungen ${at} heute: Was ist los?`, `Veranstaltungen ${at} heute`, `${name} heute`],
      weekend: [`Veranstaltungen ${at} am Wochenende (${d})`, `Veranstaltungen ${at} am Wochenende`, `${name} am Wochenende`],
    }),
    events: ["Veranstaltung", "Veranstaltungen"],
    intro: ({ n, noun, at, dates, venues }) => `Was ist los ${at}? ${n} ${noun}, ${dates}${venues > 1 ? `, an ${venues} Orten` : ""}.`,
    starts: (t, w) => [t ? `${t} heute` : "", w ? `${w} am Wochenende` : ""].filter(Boolean).join(" und ") + ".",
    free: (n) => (n === 1 ? "Eine davon ist kostenlos." : `${n} davon sind kostenlos.`),
    busiest: "Orte mit den meisten Terminen",
    sections: { today: "Heute", weekend: "Am Wochenende", "next-7-days": "In den nächsten 7 Tagen", later: "Später in diesem Monat", ongoing: "Läuft gerade" },
    empty: "Hier ist noch nichts eingetragen.",
    all: (at) => `Alle Veranstaltungen ${at}`,
    more: (at) => `Mehr ${at}`,
    nearby: "In der Nähe",
    english: "Diese Seite auf Englisch",
    addEvent: "Veranstaltung eintragen",
    addEventText: "Du veranstaltest etwas? Der Eintrag ist kostenlos.",
    home: "Start",
    allDay: "Ganztägig",
    noTime: "Uhrzeit nicht angegeben",
    topicsNav: "Themen",
    breadcrumb: "Brotkrumen",
    description: ({ n, noun, at, dates, first }) => `Was ist los ${at}? ${n} ${noun}, ${dates}${first ? `, zum Beispiel ${first}` : ""}. Mit Datum, Ort und Leuten zum Mitgehen.`,
    topics: {
      concerts: { slug: "konzerte", label: "Konzerte", noun: "Konzerte" },
      nightlife: { slug: "partys", label: "Partys und Clubs", noun: "Partys und Clubnächte" },
      comedy: { slug: "comedy", label: "Comedy und Kabarett", noun: "Comedy- und Kabarettabende" },
      theatre: { slug: "theater-tanz", label: "Theater und Tanz", noun: "Theater- und Tanzvorstellungen" },
      festivals: { slug: "feste-festivals", label: "Feste und Festivals", noun: "Feste und Festivals" },
      "food-drink": { slug: "essen-trinken", label: "Essen und Trinken", noun: "Termine rund um Essen und Trinken" },
      art: { slug: "ausstellungen", label: "Ausstellungen", noun: "Ausstellungen" },
      film: { slug: "kino", label: "Kino und Film", noun: "Filmvorführungen" },
      sports: { slug: "sport", label: "Sport", noun: "Sporttermine" },
      workshops: { slug: "workshops-kurse", label: "Workshops und Kurse", noun: "Workshops und Kurse" },
      family: { slug: "familie-kinder", label: "Für Familien und Kinder", noun: "Termine für Familien und Kinder" },
      tech: { slug: "tech", label: "Tech und Start-ups", noun: "Tech-, Start-up- und Netzwerktreffen" },
      community: { slug: "treffen", label: "Treffen und Gemeinschaft", noun: "Treffen und Nachbarschaftstermine" },
      lgbtq: { slug: "lgbtq", label: "LGBTQ+", noun: "LGBTQ+-Veranstaltungen" },
      singles: { slug: "singles", label: "Singles und Speed-Dating", noun: "Termine für Singles" },
      free: { slug: "kostenlos", label: "Kostenlose Veranstaltungen", noun: "kostenlose Veranstaltungen" },
    },
  },
  es: {
    join: { title: "Únete a Meet-Date-Party, es gratis", body: "Mira quién va, recibe recordatorios y conoce a gente que va a los mismos planes.", join: "Crear cuenta", login: "Iniciar sesión" },
    locale: "es-ES",
    base: "/es/que-hacer",
    language: "Español",
    hub: "Qué hacer en tu ciudad",
    hubTitle: "Qué hacer hoy y este fin de semana, ciudad por ciudad",
    hubDescription: "Conciertos, fiestas, exposiciones, teatro y planes gratis: los eventos de la semana, ciudad por ciudad.",
    hubIntro: "Elige una ciudad para ver los planes de hoy, del fin de semana y de los próximos días.",
    today: "hoy",
    weekend: "este-fin-de-semana",
    week: "Esta semana",
    todayShort: "Hoy",
    weekendShort: "Este fin de semana",
    heading: (at) => ({ week: `Qué hacer ${at} esta semana`, today: `Qué hacer ${at} hoy`, weekend: `Qué hacer ${at} este fin de semana` }),
    title: (at, name, d) => ({
      week: [`Qué hacer ${at} esta semana (${d})`, `Qué hacer ${at} esta semana`, `Planes ${at}`],
      today: [`Qué hacer ${at} hoy: planes y eventos`, `Qué hacer ${at} hoy`, `${name} hoy`],
      weekend: [`Qué hacer ${at} este fin de semana (${d})`, `Qué hacer ${at} este fin de semana`, `Fin de semana ${at}`],
    }),
    events: ["evento", "eventos"],
    intro: ({ n, noun, at, dates, venues }) => `${n} ${noun} ${at}, ${dates}${venues > 1 ? `, en ${venues} lugares` : ""}.`,
    starts: (t, w) => [t ? `${t} hoy` : "", w ? `${w} este fin de semana` : ""].filter(Boolean).join(" y ") + ".",
    free: (n) => (n === 1 ? "Un plan es gratis." : `${n} son gratis.`),
    busiest: "Lugares con más eventos",
    sections: { today: "Hoy", weekend: "Este fin de semana", "next-7-days": "En los próximos 7 días", later: "Más adelante este mes", ongoing: "En curso" },
    empty: "Aquí todavía no hay nada anunciado.",
    all: (at) => `Todos los eventos ${at}`,
    more: (at) => `Más planes ${at}`,
    nearby: "En ciudades cercanas",
    english: "Ver esta página en inglés",
    addEvent: "Publicar un evento",
    addEventText: "¿Organizas algo? Publicarlo es gratis.",
    home: "Inicio",
    allDay: "Todo el día",
    noTime: "Hora sin indicar",
    topicsNav: "Temas",
    breadcrumb: "Ruta de navegación",
    description: ({ n, noun, at, dates, first }) => `${n} ${noun} ${at}, ${dates}${first ? `, como ${first}` : ""}. Fechas, lugares y gente con quien ir.`,
    topics: {
      concerts: { slug: "conciertos", label: "Conciertos", noun: "conciertos" },
      nightlife: { slug: "fiestas", label: "Fiestas y clubes", noun: "fiestas y noches de club" },
      comedy: { slug: "comedia", label: "Comedia y monólogos", noun: "espectáculos de comedia" },
      theatre: { slug: "teatro-danza", label: "Teatro y danza", noun: "funciones de teatro y danza" },
      festivals: { slug: "festivales", label: "Festivales y ferias", noun: "festivales y ferias" },
      "food-drink": { slug: "gastronomia", label: "Gastronomía", noun: "eventos gastronómicos" },
      art: { slug: "exposiciones", label: "Exposiciones", noun: "exposiciones" },
      film: { slug: "cine", label: "Cine", noun: "proyecciones de cine" },
      sports: { slug: "deporte", label: "Deporte", noun: "eventos deportivos" },
      workshops: { slug: "talleres", label: "Talleres y cursos", noun: "talleres y cursos" },
      family: { slug: "ninos", label: "Planes con niños", noun: "planes con niños" },
      tech: { slug: "tecnologia", label: "Tecnología y startups", noun: "eventos de tecnología y negocios" },
      community: { slug: "comunidad", label: "Encuentros y comunidad", noun: "encuentros y eventos vecinales" },
      lgbtq: { slug: "lgbtq", label: "LGBTQ+", noun: "eventos LGBTQ+" },
      singles: { slug: "solteros", label: "Solteros y citas rápidas", noun: "eventos para solteros" },
      free: { slug: "gratis", label: "Planes gratis", noun: "planes gratis" },
    },
  },
};

/** Address of a guide page in this language. `topic` is the English slug, "tonight" or "this-weekend". */
export function localHref(lang: Lang, citySlug?: string | null, topic?: string | null) {
  const t = TEXT[lang];
  if (!citySlug) return t.base;
  const last = !topic ? null : topic === TONIGHT ? t.today : topic === WEEKEND ? t.weekend : t.topics[topic]?.slug;
  return `${t.base}/${citySlug}${last ? `/${last}` : ""}`;
}

/** The English topic slug behind a local one; undefined for an unknown word. */
export function topicFromLocal(lang: Lang, slug: string): string | undefined {
  const t = TEXT[lang];
  if (slug === t.today) return TONIGHT;
  if (slug === t.weekend) return WEEKEND;
  return TOPICS.find((x) => t.topics[x.slug]?.slug === slug && topicBySlug(x.slug))?.slug;
}

/** hreflang map for a guide that exists in two languages; null where there is no local version. */
export function guideLanguages(city: { slug: string; countryCode: string }, topic: string | null, englishPath: string) {
  const lang = cityLang(city);
  return lang ? { en: englishPath, [lang]: localHref(lang, city.slug, topic), "x-default": englishPath } : null;
}

export const LOCAL_MIN = INDEX_MIN_ITEMS;
