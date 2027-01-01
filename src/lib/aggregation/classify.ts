// Rule-based classifier: maps an imported event's title + source categories/keywords onto our EventCategory
// taxonomy (src/lib/discovery/taxonomy.ts), plus derived tags and the 18+ age gate. Multilingual keyword lists
// cover the open-data sources we import (EN, FR, ES, CA, DE, IT, FI). Pure and deterministic (unit-tested).
import { ADULT_EVENT_CATEGORIES, type EventCategory } from "@/lib/discovery/taxonomy";

export type ClassifyInput = {
  title: string;
  /** Source-provided categories, keywords, genres, classification names (any language). */
  categories?: string[];
  /** Optional description; only used for the adult and LGBTQ+ checks and as a weak fallback. */
  description?: string;
};
export type Classification = { category: EventCategory; tags: string[]; isAdult: boolean };

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Adult content: explicit terms only (word-bounded so "Sussex", "Essex" or "sextet" never match). "XXX" before
// season/edition words is a Roman numeral (the 30th season), not adult content.
const ADULT = /\b(erotic\w*|erotique|erotico|erotica|eroottinen|fetish\w*|fetisch\w*|bdsm|kinky (party|night)|swinger\w*|libertin\w*|sex ?party|sexparty|strip ?club|striptease|stripper\w*|xxx(?! (stagione|edizione|edicion|edicio|edition|season|saison|temporada|ausgabe|festival|rassegna|anniversar\w*|anniversaire|aniversario))|porn\w*|nsfw|adults? only|nur fur erwachsene|reserve aux adultes|solo adultos|playparty|play party)\b/;
/** "18+" / K18 age limits (alcohol licences, gigs) are tagged but are not adult content. */
const AGE18 = /(^|[\s(])(18\s?\+|k-?18|ab 18|des 18 ans|\+18)(?=$|[\s),.])/;
const LGBTQ = /\b(lgbt\w*|lgtb\w*|lgbtiq\w*|queer\w*|pride|gay|lesbi\w*|bisexual\w*|trans(gender)?|drag ?(queen|king|show|brunch)|sateenkaari\w*|csd|christopher street day)\b/;

type Rule = { category: EventCategory; re: RegExp; tag?: string };
// Order matters: the first matching rule wins (specific → general).
const RULES: Rule[] = [
  { category: "hackathon", re: /\b(hackathon\w*|hack ?day|hack ?night|game ?jam|codefest|hackaton\w*)\b/, tag: "tech" },
  { category: "ai", re: /\b(ai|a\.i\.|artificial intelligence|machine learning|deep learning|llm\w*|genai|generative ai|intelligence artificielle|inteligencia artificial|kunstliche intelligenz|tekoaly\w*|data science)\b/, tag: "tech" },
  { category: "startup", re: /\b(startup\w*|start-up\w*|founder\w*|pitch (night|day|competition)|demo ?day|venture capital|vc|incubat\w*|accelerat\w*|entrepreneur\w*|emprenedor\w*|emprendedor\w*|yrittaj\w*)\b/, tag: "tech" },
  { category: "developer", re: /\b(meetup|tech talk\w*|developer\w*|devs?|coding|programm\w*|javascript|typescript|python|rust|golang|java|react|kubernetes|devops|cloud native|open source|linux|software|web3|blockchain|cybersecurity|cyber ?security|hackerspace|informatique|informatica|ohjelmointi)\b/, tag: "tech" },
  { category: "speed-dating", re: /\b(speed ?dating|speed-dating|citas rapidas)\b/, tag: "dating" },
  { category: "singles", re: /\b(singles?|celibataires?|solteros?|solters?|sinkut|dating|single party)\b/, tag: "dating" },
  { category: "conference", re: /\b(conference\w*|conferencia\w*|conferencie\w*|konferenz\w*|konferenssi\w*|summit|congress\w*|congres|congreso|symposium|colloque|convention|trade (fair|show)|salon professionnel|seminar\w*|seminaire|webinar)\b/ },
  { category: "networking", re: /\b(networking|network(ing)? (event|drinks|night)|business mixer|mixer|afterwork|after-work|apero pro|meet (and|&) greet)\b/ },
  { category: "corporate", re: /\b(corporate|company (party|event|offsite)|team ?building|offsite|office party|christmas party|holiday party|staff party|soiree d'entreprise)\b/ },
  { category: "college", re: /\b(universit\w*|college|campus|student\w*|etudiant\w*|estudiant\w*|alumni|freshers?|graduation|yliopisto\w*|opiskelij\w*|hochschule|fakultat|school|ecole|escola|escuela|lycee|schule)\b/ },
  { category: "festival", re: /\b(music festival|open air|openair|festival de musique|musikfestival|festival musical|festival (electro\w*|techno|jazz|rock|rap|hip hop|metal|reggae|blues|pop)|(electro\w*|techno|jazz|rock|rap|metal|reggae|blues|pop) festival)\b/, tag: "music" },
  { category: "techno", re: /\b(techno|tekno|house music|rave|minimal|electronic music|electronica|musique electronique|elektro\w*)\b/, tag: "music" },
  { category: "dj-night", re: /\b(dj|djs|dj set|b2b|club night|clubnacht)\b/, tag: "music" },
  { category: "concert", re: /\b(concert\w*|concierto\w*|konzert\w*|konsert\w*|live music|gig|recital|orchestra\w*|orquestra|orquesta|jazz|choir|chorale|opera|ooppera|musiikki|musique|musica|music)\b/, tag: "music" },
  { category: "nightlife", re: /\b(party|parties|clubbing|nightlife|soiree|fiesta|bileet|juhla|club|disco)\b/ },
  { category: "cultural-festival", re: /\b(festival\w*|fest|carnival|carnaval|fete|festa major|feria|fiesta mayor|christmas market|marche de noel|weihnachtsmarkt|joulumarkkinat|street fair)\b/ },
  { category: "film", re: /\b(film\w*|cinema\w*|cine|movie\w*|screening|projection|elokuva\w*|kino)\b/ },
  { category: "theatre", re: /\b(theatre|theater|teatre|teatro|teatteri\w*|theatr\w*|dance|danse|dansa|danza|tanssi\w*|ballet|circus|cirque|circ|comedy|humour|humor|stand-?up|komedia\w*|spectacle|espectacle|espectaculo|musical|performance)\b/ },
  { category: "art", re: /\b(exhibition\w*|exposition|exposicio|exposicion|ausstellung|nayttely|museum|museu|musee|museo|gallery|galerie|art|arts|arte|taide|vernissage|photograph\w*|sculpture)\b/ },
  { category: "food-drink", re: /\b(food|wine|beer|tasting|degustation|degustacio|gastronom\w*|brunch|dinner|cooking|cuisine|cuina|cocina|ruoka|viini|olut|cocktail\w*|market|marche|mercat|mercado)\b/ },
  { category: "sports", re: /\b(sport\w*|deporte\w*|esport\w*|urheilu|run|running|marathon|yoga|fitness|football|futbol|soccer|basketball|tennis|cycling|hike|hiking|climbing|swim\w*|match)\b/ },
  { category: "workshop", re: /\b(workshop\w*|atelier\w*|taller\w*|class|classes|course\w*|cours|curs\w*|curso\w*|tyopaja\w*|kurssi\w*|training|masterclass|tutorial)\b/ },
  { category: "travel", re: /\b(travel\w*|backpack\w*|nomad\w*|expat\w*|couchsurf\w*|language exchange|intercambio|tandem)\b/ },
  { category: "social", re: /\b(social|meet ?new people|game night|board games|quiz|trivia|karaoke|pub quiz)\b/ },
  { category: "community", re: /\b(community|communaute|comunitat|comunidad|debate|debat|talk|lecture|conferencia|rencontre|neighbou?rhood|volunteer\w*|library|bibliotheque|biblioteca|kirjasto)\b/ },
];

// LIVE-010: last-resort rules, tried only when nothing above (title, source categories or description) matched,
// so they can move an event out of "other" but never change an existing classification. They cover the open-data
// library and civic programmes (kulturdaten Berlin, Linked Events Helsinki, Barcelona) that dominate "other".
const FALLBACK_RULES: Rule[] = [
  { category: "family", re: /\b(family|families|familien?|famille|familias?|kids|children|kinder\w*|enfants|ninos|nens|lapset|lasten|babies|vauva\w*|toddlers?|bilderbuch\w*|kita)\b/ },
  { category: "community", re: /\b(lectures?|lesung\w*|vorlese\w*|vorlesen|reading|book clubs?|lukupiiri\w*|literature|literatur|libraries|bibliothek\w*|information events?|infoveranstaltung\w*|sprechstunde\w*|beratung|guidance|politics|participation|peer support|conversation|language cafes?|sprachcafe|kielikahvila\w*|xerrad\w*|col\.?·?loquis?|taules rodones|charla\w*|older people|senior\w*|neighbourhood|stadtteil\w*)\b/ },
  { category: "social", re: /\b(games|spieleabend\w*|spielen|schach\w*|chess|board games?|lautapel\w*)\b/ },
  { category: "workshop", re: /\b(handicrafts?|handarbeit\w*|stricken|knitting|homework help|hausaufgabenhilfe|malstunde|crafts?)\b/ },
];

/** Tags derived independently of the winning category (several can apply). */
const TAG_RULES: [string, RegExp][] = [
  ["tech", /\b(tech|technology|technologie|tecnologia|teknologia|software|developer\w*|startup\w*|hackathon\w*|ai|coding)\b/],
  ["free", /\b(free entry|free admission|entree libre|entree gratuite|gratuit|gratis|ilmainen|vapaa paasy)\b/],
  ["outdoor", /\b(outdoor|open air|openair|plein air|aire lliure|al aire libre|ulkoilma)\b/],
  ["family", /\b(family|famille|familia|familiar|kids|children|enfants|nens|ninos|lapset|perhe\w*)\b/],
];

export function classifyEvent(input: ClassifyInput, fallback: EventCategory = "other"): Classification {
  const title = fold(input.title ?? "");
  const cats = fold((input.categories ?? []).join(" | "));
  const desc = fold((input.description ?? "").slice(0, 2000));
  const primary = `${title} | ${cats}`;
  const tags = new Set<string>();

  // Title + source categories only: descriptions mention ages/venues too loosely to gate on.
  const isAdult = ADULT.test(primary);
  if (AGE18.test(primary) || AGE18.test(desc.slice(0, 600))) tags.add("age:18+");
  const lgbtq = LGBTQ.test(primary);
  if (lgbtq) tags.add("lgbtq");
  for (const [tag, re] of TAG_RULES) if (re.test(primary)) tags.add(tag);

  let category: EventCategory | null = null;
  if (isAdult) category = "adult";
  else if (lgbtq && !/\b(festival|concert|exhibition|film)\b/.test(title)) category = "lgbtq";
  if (!category) {
    // Title first (most specific), then source categories.
    for (const text of [title, cats]) {
      const hit = RULES.find((r) => r.re.test(text));
      if (hit) {
        category = hit.category;
        if (hit.tag) tags.add(hit.tag);
        break;
      }
    }
  }
  if (!category) {
    const hit = RULES.find((r) => r.re.test(desc.slice(0, 400)));
    category = hit?.category ?? FALLBACK_RULES.find((r) => r.re.test(primary))?.category ?? fallback;
  }
  if (isAdult) tags.add("18+");
  return { category, tags: [...tags].slice(0, 30), isAdult: isAdult || ADULT_EVENT_CATEGORIES.includes(category) };
}
