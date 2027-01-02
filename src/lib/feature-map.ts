// Every feature a member can use, grouped by the job it does, in plain words. It feeds the "Explore everything"
// page (/everything) and the first-steps card on Home, so a new visitor can find each feature from the navigation
// instead of only by address. When you add a screen, add it here too (tests/feature-map.test.ts checks the links).
export type Feature = { label: string; href: string; icon: string; what: string; account?: boolean };
export type FeatureGroup = { id: string; title: string; intro: string; items: Feature[] };

export const FEATURE_GROUPS: FeatureGroup[] = [
  {
    id: "find",
    title: "Find things to do",
    intro: "Browse without an account: events, places and guides for any city.",
    items: [
      { label: "What's on", href: "/discover", icon: "compass", what: "Events, places and nightlife near you, in one place." },
      { label: "From around the web", href: "/discover/web", icon: "globe", what: "What other sites say about concerts, parties and food." },
      { label: "Events", href: "/events", icon: "calendar", what: "Concerts, parties, workshops and meetups. Filter by date, type and price." },
      { label: "Things to do by city", href: "/things-to-do", icon: "map", what: "City guides for tonight, this weekend and every topic." },
      { label: "Date and outing ideas", href: "/ideas", icon: "lightbulb", what: "Ideas that link to real events and places you can go to." },
      { label: "Nightlife", href: "/nightlife", icon: "music", what: "Club nights, line-ups and who is playing tonight." },
      { label: "Clubs and bars", href: "/nightlife/clubs", icon: "martini", what: "Nightclubs, bars and music venues with opening hours." },
      { label: "Places map", href: "/venues", icon: "pin", what: "Venues on a map, with reviews and what is coming up." },
      { label: "Cities", href: "/cities", icon: "globe", what: "Pick any city to see its events, places and groups." },
      { label: "Search", href: "/discover/search", icon: "search", what: "Search events, places, communities and people at once." },
    ],
  },
  {
    id: "people",
    title: "Meet people",
    intro: "Go out with others, join groups, or date if you want to.",
    items: [
      { label: "Meet people", href: "/people", icon: "users-round", what: "Dating, going out, communities and networking on one page." },
      { label: "Go together", href: "/go-together", icon: "handshake", what: "Join an open outing or ask someone going to the same event.", account: true },
      { label: "Communities", href: "/communities", icon: "users", what: "Local groups with posts, events, members and a group chat." },
      { label: "Your groups", href: "/groups", icon: "users-round", what: "The communities you joined, with their latest activity.", account: true },
      { label: "Networking", href: "/networking", icon: "briefcase", what: "Meet professionals who chose to be listed, and professional events.", account: true },
      { label: "Dating", href: "/dating/discover", icon: "heart", what: "Optional and separate from your social profile. 18+ only.", account: true },
      { label: "Creators", href: "/explore", icon: "star", what: "Follow people who post photos, videos and updates." },
      { label: "Invite friends", href: "/invite", icon: "user-plus", what: "Share your link so friends can join you.", account: true },
    ],
  },
  {
    id: "plans",
    title: "Your plans",
    intro: "Everything you said yes to, in one place.",
    items: [
      { label: "Your tickets", href: "/events/tickets", icon: "ticket", what: "Events you are going to, with the entry code to show.", account: true },
      { label: "Your calendar", href: "/events/calendar", icon: "calendar-range", what: "Your plans by month. Subscribe from another calendar app.", account: true },
      { label: "Saved", href: "/saved", icon: "bookmark", what: "Events, places, communities and outings you saved.", account: true },
      { label: "Saved places", href: "/venues/favorites", icon: "bookmark", what: "Bars, clubs and venues you want to go back to.", account: true },
    ],
  },
  {
    id: "talk",
    title: "Talk and share",
    intro: "Stay in touch before and after you go out.",
    items: [
      { label: "Home feed", href: "/home", icon: "home", what: "Posts from people and groups you follow, and what's on near you.", account: true },
      { label: "Messages", href: "/messages", icon: "message", what: "Private conversations with people you know.", account: true },
      { label: "Group chats", href: "/chats", icon: "messages", what: "Chats for your outings, events and communities.", account: true },
      { label: "Notifications", href: "/notifications", icon: "bell", what: "Replies, invites, follows and reminders.", account: true },
      { label: "Stories", href: "/home#stories", icon: "clock", what: "Photos and short texts that disappear after 24 hours.", account: true },
      { label: "Videos", href: "/videos", icon: "clapperboard", what: "Short videos from creators you follow." },
    ],
  },
  {
    id: "create",
    title: "Create and host",
    intro: "Free to publish. You check everything before it goes live.",
    items: [
      { label: "Create an event", href: "/events/new", icon: "calendar-plus", what: "One event with RSVPs and a QR ticket for each guest.", account: true },
      { label: "Add many events", href: "/events/import", icon: "file-up", what: "Connect a calendar, upload a file or paste a table.", account: true },
      { label: "Plan an outing", href: "/go-together/new", icon: "handshake", what: "A small plan with people you approve.", account: true },
      { label: "Create a community", href: "/communities/new", icon: "users", what: "A group for people who share an interest.", account: true },
      { label: "Add a place", href: "/venues/new", icon: "pin-plus", what: "Add a venue you know, or claim your own.", account: true },
      { label: "Organiser pages", href: "/organizers", icon: "store", what: "Pages for clubs, promoters and hosts with all their events." },
      { label: "Write a post", href: "/creator/posts/new", icon: "pen", what: "Text, photos or a video for your followers.", account: true },
      { label: "Creator page", href: "/creator/settings", icon: "sparkles", what: "Your own public page with followers. You do not need it to post.", account: true },
    ],
  },
  {
    id: "account",
    title: "Account, help and safety",
    intro: "Control who sees you, and get help when you need it.",
    items: [
      { label: "Settings", href: "/settings", icon: "settings", what: "Profile, notifications, privacy, appearance and your data.", account: true },
      { label: "Go-together profile and privacy", href: "/go-together/settings", icon: "lock", what: "Choose whether people can ask you to go out together.", account: true },
      { label: "Safety center", href: "/dating/safety", icon: "shield", what: "How to meet safely, block and report.", account: true },
      { label: "Plans and pricing", href: "/pricing", icon: "sparkles", what: "Paid plans are free while we launch. Nobody is charged." },
      { label: "Help centre", href: "/help", icon: "help", what: "Short answers about accounts, events, groups and privacy." },
      { label: "Community guidelines", href: "/community-guidelines", icon: "flag", what: "What is and is not allowed here." },
      { label: "Contact support", href: "/support", icon: "life-buoy", what: "Write to us when something does not work." },
    ],
  },
];

/** First steps shown on Home to a new member; each is a link to the screen that does it. */
export const FIRST_STEPS: { id: string; label: string; what: string; href: string }[] = [
  { id: "city", label: "Pick your city", what: "See events and groups near you.", href: "/cities" },
  { id: "event", label: "Find an event", what: "Tap Interested or Going to save it.", href: "/events" },
  { id: "group", label: "Join a community", what: "Meet people who like the same things.", href: "/communities" },
  { id: "together", label: "Go with someone", what: "Join an outing or start your own.", href: "/go-together" },
  { id: "profile", label: "Add a photo and bio", what: "Help people recognise you.", href: "/settings#profile" },
];

export type FirstStepId = "city" | "event" | "group" | "together" | "profile";
/** Which first steps a member has already done, from plain counts (profile/me/first-steps). */
export function firstStepsDone(c: { homeCity: boolean; rsvps: number; communities: number; outings: number; avatar: boolean; bio: boolean }): Record<FirstStepId, boolean> {
  return { city: c.homeCity, event: c.rsvps > 0, group: c.communities > 0, together: c.outings > 0, profile: c.avatar && c.bio };
}
