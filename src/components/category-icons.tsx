// One icon per category, for menus, chips and saved items. Covers community topics, event types and kinds of outing.
import {
  Baby, Brain, BriefcaseBusiness, Building2, CalendarDays, ChefHat, Clapperboard, Code2, Disc3, GraduationCap, Handshake, Heart, HeartHandshake,
  Landmark, MapPin, MessagesSquare, Mic2, MoonStar, Music2, Network, Palette, PartyPopper, Plane, Rainbow, Rocket, ShieldAlert, Sparkles, Theater,
  Ticket, Trophy, UsersRound, Utensils, type LucideIcon,
} from "lucide-react";
import { categoryStyle } from "@/lib/category-palette";

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  // community topics
  SOCIAL: UsersRound, STARTUP: Rocket, AI: Brain, DEVELOPER: Code2, CORPORATE: Building2, NIGHTLIFE: MoonStar, MUSIC: Music2, TRAVEL: Plane,
  DATING: Heart, FOOD: Utensils, SPORTS: Trophy, ARTS: Palette, OTHER: Sparkles,
  // event types
  techno: Disc3, "dj-night": Disc3, nightlife: MoonStar, concert: Music2, festival: PartyPopper, "cultural-festival": PartyPopper,
  "food-drink": Utensils, art: Palette, sports: Trophy, startup: Rocket, ai: Brain, developer: Code2, hackathon: Code2, networking: Network,
  business: BriefcaseBusiness, corporate: Building2, workshop: GraduationCap, singles: Heart, "speed-dating": HeartHandshake, social: UsersRound,
  "social-dinner": ChefHat, "private-party": PartyPopper, community: Landmark, travel: Plane, conference: Mic2, college: GraduationCap,
  lgbtq: Rainbow, theatre: Theater, film: Clapperboard, family: Baby, adult: ShieldAlert, other: Sparkles,
  // kinds of outing (SOCIAL and TRAVEL are shared with the topics above)
  EVENT_COMPANION: Ticket, GROUP_OUTING: UsersRound, DATE: Heart, NETWORKING: Handshake,
  // things people save
  EVENT: CalendarDays, VENUE: MapPin, COMMUNITY: UsersRound, OUTING: Handshake, CHAT: MessagesSquare,
};

const OUTING_TOPIC: Record<string, string> = { EVENT_COMPANION: "MUSIC", GROUP_OUTING: "SOCIAL", DATE: "DATING", NETWORKING: "CORPORATE" };

/** Small tinted square with the category's icon in the category's colour. Decorative: the label sits next to it. */
export function CategoryGlyph({ category, size = 16 }: { category: string; size?: number }) {
  const Icon = CATEGORY_ICONS[category] ?? Sparkles;
  return (
    <span className="mdp-category-glyph" aria-hidden="true" style={{ "--cat": categoryStyle(OUTING_TOPIC[category] ?? category).color } as React.CSSProperties}>
      <Icon size={size} />
    </span>
  );
}
