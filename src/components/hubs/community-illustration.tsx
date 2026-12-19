export function CommunityIllustration() {
  return (
    <svg className="hub-empty-art" viewBox="0 0 160 112" role="img" aria-label="People meeting in a community">
      <defs>
        <linearGradient id="hub-art-bg" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#0866ff" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <circle cx="80" cy="56" r="47" fill="#eaf2ff" />
      <path d="M34 84c4-17 19-25 34-25s28 8 32 25v8H34z" fill="url(#hub-art-bg)" />
      <circle cx="68" cy="42" r="16" fill="#f2bd91" />
      <path d="M52 42c0-15 9-23 19-23 11 0 19 8 18 21-7-2-12-7-15-12-5 7-12 11-22 14" fill="#293b67" />
      <path d="M90 87c3-12 13-19 25-19 10 0 19 6 22 17v7H90z" fill="#31a24c" />
      <circle cx="115" cy="54" r="12" fill="#e5a982" />
      <path d="M103 54c0-11 5-18 13-18 9 0 14 7 13 17-8 0-13-3-17-8-2 4-5 7-9 9" fill="#47345f" />
      <path d="m36 28 3 7 7 3-7 3-3 7-3-7-7-3 7-3zm91-5 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ffb928" />
      <circle cx="38" cy="61" r="3" fill="#e4405f" />
    </svg>
  );
}
