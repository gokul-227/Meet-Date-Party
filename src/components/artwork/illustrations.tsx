// Original multi-colour SVG illustrations for Meet-Date-Party.
// Flat, friendly, vibrant enterprise aesthetic with gentle CSS keyframe motion.
// No external assets, no Meta/Facebook artwork.

export function EventsHeroArt({ className }: { className?: string }) {
  return (
    <svg className={`mdp-art ${className ?? ""}`} viewBox="0 0 260 160" role="img" aria-label="Live event tickets, calendar, and concert lights">
      <ellipse cx="130" cy="86" rx="108" ry="62" fill="rgba(255,255,255,0.12)" />
      {/* Concert spotlights */}
      <polygon points="60,12 108,148 34,148" fill="rgba(253,224,71,0.18)" />
      <polygon points="200,12 226,148 152,148" fill="rgba(56,189,248,0.18)" />
      {/* Calendar tile */}
      <g className="mdp-art-float" transform="translate(52, 34)">
        <rect width="102" height="94" rx="16" fill="#ffffff" />
        <rect width="102" height="28" rx="16" fill="#f02849" />
        <rect y="14" width="102" height="14" fill="#f02849" />
        <circle cx="28" cy="14" r="5" fill="#fff" />
        <circle cx="74" cy="14" r="5" fill="#fff" />
        <rect x="18" y="42" width="18" height="14" rx="4" fill="#0866ff" />
        <rect x="42" y="42" width="18" height="14" rx="4" fill="#e2e8f0" />
        <rect x="66" y="42" width="18" height="14" rx="4" fill="#31a24c" />
        <rect x="18" y="64" width="18" height="14" rx="4" fill="#f7b928" />
        <rect x="42" y="64" width="18" height="14" rx="4" fill="#e4405f" />
        <rect x="66" y="64" width="18" height="14" rx="4" fill="#8b5cf6" />
      </g>
      {/* Ticket */}
      <g className="mdp-art-float-delay" transform="translate(132, 68) rotate(-10)">
        <rect width="98" height="50" rx="10" fill="#f7b928" />
        <circle cx="0" cy="25" r="7" fill="#5148e5" />
        <circle cx="98" cy="25" r="7" fill="#5148e5" />
        <line x1="28" y1="10" x2="28" y2="40" stroke="#fff" strokeWidth="2" strokeDasharray="4 4" />
        <rect x="38" y="16" width="44" height="6" rx="3" fill="#182230" opacity="0.85" />
        <rect x="38" y="28" width="28" height="5" rx="2.5" fill="#182230" opacity="0.55" />
      </g>
      <circle cx="208" cy="34" r="8" fill="#34d399" className="mdp-art-twinkle" />
      <path d="M36 42l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fde047" className="mdp-art-twinkle-2" />
    </svg>
  );
}

export function NightlifeHeroArt({ className }: { className?: string }) {
  return (
    <svg className={`mdp-art ${className ?? ""}`} viewBox="0 0 260 156" role="img" aria-label="Nightlife club lights and equalizer bars">
      <circle cx="130" cy="78" r="64" fill="rgba(255,255,255,0.12)" />
      {/* Disco ball */}
      <line x1="130" y1="0" x2="130" y2="32" stroke="rgba(255,255,255,0.7)" strokeWidth="2" />
      <circle cx="130" cy="54" r="24" fill="#e2e8f0" className="mdp-art-pulse" />
      <path d="M108 54h44M130 30v48M114 40h32M114 68h32" stroke="#8b5cf6" strokeWidth="1.5" opacity="0.5" />
      {/* Equalizer bars */}
      <g>
        <rect x="44" y="102" width="16" height="42" rx="8" fill="#fde047" className="mdp-art-eq" />
        <rect x="68" y="88" width="16" height="56" rx="8" fill="#38bdf8" className="mdp-art-eq mdp-art-eq-2" />
        <rect x="92" y="96" width="16" height="48" rx="8" fill="#fb7185" className="mdp-art-eq mdp-art-eq-3" />
        <rect x="116" y="84" width="16" height="60" rx="8" fill="#34d399" className="mdp-art-eq mdp-art-eq-4" />
        <rect x="140" y="92" width="16" height="52" rx="8" fill="#c084fc" className="mdp-art-eq mdp-art-eq-5" />
        <rect x="164" y="86" width="16" height="58" rx="8" fill="#ff7a00" className="mdp-art-eq mdp-art-eq-2" />
        <rect x="188" y="100" width="16" height="44" rx="8" fill="#f472b6" className="mdp-art-eq mdp-art-eq-3" />
      </g>
      <circle cx="48" cy="40" r="6" fill="#fde047" className="mdp-art-twinkle" />
      <circle cx="216" cy="46" r="7" fill="#38bdf8" className="mdp-art-twinkle-2" />
      <path d="M188 22l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#fff" className="mdp-art-twinkle" />
    </svg>
  );
}

export function CitySkylineArt({ className }: { className?: string }) {
  return (
    <svg className={`mdp-art ${className ?? ""}`} viewBox="0 0 280 156" role="img" aria-label="Colourful city skyline illustration">
      <circle cx="216" cy="44" r="24" fill="#fde047" className="mdp-art-pulse" />
      <rect x="24" y="88" width="42" height="58" rx="6" fill="#38bdf8" />
      <rect x="74" y="54" width="48" height="92" rx="8" fill="#8b5cf6" />
      <rect x="130" y="72" width="44" height="74" rx="6" fill="#e4405f" />
      <rect x="182" y="44" width="46" height="102" rx="8" fill="#31a24c" />
      <rect x="236" y="78" width="30" height="68" rx="6" fill="#ff7a00" />
      <g fill="#ffffff" opacity="0.88">
        <rect x="34" y="100" width="8" height="10" rx="2" />
        <rect x="48" y="100" width="8" height="10" rx="2" />
        <rect x="86" y="68" width="9" height="11" rx="2" />
        <rect x="102" y="68" width="9" height="11" rx="2" />
        <rect x="86" y="88" width="9" height="11" rx="2" />
        <rect x="142" y="86" width="8" height="10" rx="2" />
        <rect x="156" y="104" width="8" height="10" rx="2" />
        <rect x="194" y="60" width="9" height="11" rx="2" />
        <rect x="210" y="60" width="9" height="11" rx="2" />
      </g>
      <circle cx="52" cy="38" r="10" fill="rgba(255,255,255,0.65)" className="mdp-art-float" />
      <circle cx="64" cy="40" r="8" fill="rgba(255,255,255,0.55)" className="mdp-art-float" />
      <rect x="12" y="140" width="256" height="10" rx="5" fill="rgba(255,255,255,0.28)" />
    </svg>
  );
}

export function PromoStartCommunityArt({ className }: { className?: string }) {
  return (
    <svg className={`mdp-art ${className ?? ""}`} viewBox="0 0 180 128" role="img" aria-label="Launch your own community">
      <circle cx="90" cy="64" r="52" fill="rgba(255,255,255,0.16)" />
      <g className="mdp-art-float">
        <path d="M90 18c18 14 26 36 26 56l-26-10-26 10c0-20 8-42 26-56z" fill="#ffffff" />
        <circle cx="90" cy="48" r="9" fill="#0866ff" />
        <path d="M64 74l-14 14 22-4z" fill="#f7b928" />
        <path d="M116 74l14 14-22-4z" fill="#f7b928" />
        <path d="M82 78l8 22 8-22z" fill="#ff7a00" className="mdp-art-pulse" />
      </g>
      <circle cx="38" cy="40" r="6" fill="#fde047" className="mdp-art-twinkle" />
      <circle cx="144" cy="36" r="5" fill="#34d399" className="mdp-art-twinkle-2" />
      <path d="M142 86l2.5 5.5 5.5 2.5-5.5 2.5-2.5 5.5-2.5-5.5-5.5-2.5 5.5-2.5z" fill="#fde047" className="mdp-art-twinkle" />
    </svg>
  );
}

export function EmptyEventsArt({ className }: { className?: string }) {
  return (
    <svg className={`mdp-art ${className ?? ""}`} viewBox="0 0 160 112" role="img" aria-label="No events yet">
      <circle cx="80" cy="56" r="46" fill="#e8f2ff" />
      <rect x="42" y="28" width="76" height="62" rx="12" fill="#fff" stroke="#cbd5e1" strokeWidth="2" />
      <rect x="42" y="28" width="76" height="20" rx="12" fill="#0866ff" />
      <rect x="42" y="38" width="76" height="10" fill="#0866ff" />
      <circle cx="62" cy="64" r="7" fill="#f7b928" />
      <circle cx="82" cy="64" r="7" fill="#31a24c" />
      <circle cx="102" cy="64" r="7" fill="#e4405f" />
      <rect x="54" y="77" width="52" height="5" rx="2.5" fill="#cbd5e1" />
      <path d="M126 24l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#8b5cf6" className="mdp-art-twinkle" />
    </svg>
  );
}

export function VenuesHeroArt({ className }: { className?: string }) {
  return (
    <svg className={`mdp-art ${className ?? ""}`} viewBox="0 0 260 156" role="img" aria-label="City map with vibrant venue pins">
      <rect x="26" y="28" width="208" height="106" rx="18" fill="rgba(255,255,255,0.92)" />
      <path d="M26 78h208M96 28v106M166 28v106" stroke="#cbd5e1" strokeWidth="8" />
      <rect x="38" y="40" width="46" height="28" rx="6" fill="#dcfce7" />
      <rect x="108" y="90" width="46" height="32" rx="6" fill="#dbeafe" />
      <rect x="178" y="40" width="44" height="28" rx="6" fill="#fef3c7" />
      <g className="mdp-art-float" transform="translate(114, 34)">
        <path d="M16 0C7.2 0 0 7.2 0 16c0 12 16 28 16 28s16-16 16-28C32 7.2 24.8 0 16 0z" fill="#f02849" />
        <circle cx="16" cy="16" r="6" fill="#fff" />
      </g>
      <g className="mdp-art-float-delay" transform="translate(48, 76)">
        <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 21 12 21s12-12 12-21C24 5.4 18.6 0 12 0z" fill="#31a24c" />
        <circle cx="12" cy="12" r="4.5" fill="#fff" />
      </g>
      <g className="mdp-art-float-fast" transform="translate(186, 62)">
        <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 21 12 21s12-12 12-21C24 5.4 18.6 0 12 0z" fill="#8b5cf6" />
        <circle cx="12" cy="12" r="4.5" fill="#fff" />
      </g>
    </svg>
  );
}

export function EmptyDatingArt({ className }: { className?: string }) {
  return (
    <svg className={`mdp-art ${className ?? ""}`} viewBox="0 0 160 112" role="img" aria-label="Dating heart illustration">
      <circle cx="80" cy="56" r="46" fill="#fce7f3" />
      <path
        className="mdp-art-heart"
        d="M80 86S48 67 48 45c0-11 8.5-19 18.5-19 6 0 11 3.3 13.5 8 2.5-4.7 7.5-8 13.5-8C103.5 26 112 34 112 45c0 22-32 41-32 41z"
        fill="#e4405f"
      />
      <path d="M36 30l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#f7b928" className="mdp-art-twinkle" />
      <circle cx="126" cy="36" r="5" fill="#8b5cf6" className="mdp-art-twinkle-2" />
    </svg>
  );
}
