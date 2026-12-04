import "./globals.css";
import "./states.css";
import "./social.css";
import "./dating.css";
import "./discovery-shell.css";
import "./discovery-events.css";
import "./discovery-social.css";
import "./discovery-admin.css";
import "./discovery-data.css";
export const metadata = {
  title: "Meet-Date-Party — Discover places, events, people and experiences",
  description:
    "Discover events, nightlife, venues, communities, creators and people to go out with — anywhere in the world.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
