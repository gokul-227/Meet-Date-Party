// Small overlay for hero images: "Illustration" for AI-generated covers, or the photo credit (author, licence,
// source link) for Wikimedia Commons / licensed photos. Required attribution for CC BY / CC BY-SA images.
import type { ImageCredit } from "@/lib/media/covers";

export function CoverCredit({ ai, credit }: { ai: boolean; credit?: ImageCredit | null }) {
  if (ai)
    return (
      <span className="cover-credit" title="AI-generated illustration, not a photo of this listing">
        Illustration
      </span>
    );
  if (!credit) return null;
  return (
    <span className="cover-credit">
      Photo{credit.author ? `: ${credit.author}` : ""}
      {credit.license ? (
        <>
          {" · "}
          {credit.licenseUrl ? (
            <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer license">
              {credit.license}
            </a>
          ) : (
            credit.license
          )}
        </>
      ) : null}
      {credit.sourceUrl ? (
        <>
          {" · "}
          <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">
            {credit.provider === "wikimedia-commons" ? "Wikimedia Commons" : "Source"}
          </a>
        </>
      ) : null}
    </span>
  );
}
