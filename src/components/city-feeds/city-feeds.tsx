// City page box (components/related-guides.tsx): subscribe to the city's public calendar, or put "This week in
// <city>" on your own website (lib/city-feed.ts). Plain links, nothing to sign up for, no tracking.
import Link from "next/link";
import { calendarPath, embedPath, widgetCode } from "@/lib/city-feed";
import { absUrl } from "@/lib/seo";
import type { Topic } from "@/lib/things-to-do";
import { CopyCode } from "./copy-code";

/** webcal:// opens the calendar app's "subscribe" screen; Google Calendar takes the same address as `cid`. */
export const webcalUrl = (path: string) => absUrl(path).replace(/^https?:\/\//, "webcal://");
export const googleCalendarUrl = (path: string) => `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl(path))}`;

export function CityFeeds({ city, topics }: { city: { slug: string; name: string }; topics: Topic[] }) {
  const all = calendarPath(city.slug);
  return (
    <section className="city-feeds" aria-labelledby="city-feeds-h">
      <h2 id="city-feeds-h">Keep up with {city.name}</h2>
      <div className="city-feeds__row">
        <strong>Add this city to my calendar</strong>
        <p>New public events appear in your calendar app by themselves. No account needed.</p>
        <nav aria-label={`Calendar for ${city.name}`}>
          <a href={webcalUrl(all)} rel="nofollow">Apple or Outlook calendar</a>
          <a href={googleCalendarUrl(all)} rel="nofollow noopener" target="_blank">Google Calendar</a>
          <a href={all} rel="nofollow">Download .ics</a>
        </nav>
        {topics.length > 0 && (
          <nav aria-label={`Calendars by topic in ${city.name}`}>
            <span>Only one topic:</span>
            {topics.map((t) => (
              <a key={t.slug} href={webcalUrl(calendarPath(city.slug, t.slug))} rel="nofollow">
                {t.label}
              </a>
            ))}
          </nav>
        )}
      </div>
      <details className="city-feeds__row">
        <summary>Put &ldquo;This week in {city.name}&rdquo; on your website</summary>
        <p>
          A small list of the next events, free to embed. It has no ads, no cookies and no tracking, and links back here.{" "}
          <Link href={embedPath(city.slug)} prefetch={false} rel="nofollow" target="_blank">
            See the widget
          </Link>
        </p>
        <CopyCode id={`embed-${city.slug}`} code={widgetCode(city)} label="Copy this code into your page" />
      </details>
    </section>
  );
}
