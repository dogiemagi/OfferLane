/* Brand identity in one place. "OfferLane" is an invented placeholder brand:
   check name and domain availability before a public launch, then change it here. */
export const BRAND = {
  name: "OfferLane",
  company: "OfferLane Technologies",
  tagline: "Your lane to the offer letter.",
  pitch: "Interview preparation built from your resume: a day-by-day plan, real questions candidates were asked, and practice that tells you exactly what to fix.",
  supportEmail: "support@offerlane.example",
  year: new Date().getFullYear(),
};

/** Logo mark: a road lane rising to a flag, in the brand blue and yellow. */
export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="logo-mark">
      <defs>
        <clipPath id="olc"><rect width="40" height="40" rx="11" /></clipPath>
        <linearGradient id="olg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3d6bff" />
          <stop offset="1" stopColor="#1d3fd8" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#olg)" />
      {/* A lane running toward a flag: the road to the offer */}
      <g clipPath="url(#olc)">
        <path d="M8 40 L17.6 17 H22.4 L32 40 Z" fill="#fff" />
        <path d="M20 37.5v-4.2M20 29.3v-3.4M20 22.6v-2.4" stroke="#2652f0" strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <path d="M20 17V6.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M20.6 6.6 L28.4 8.9 L20.6 11.4 Z" fill="#ffc83d" />
    </svg>
  );
}

export function Logo({ size = 34, light = false }: { size?: number; light?: boolean }) {
  return (
    <span className={"logo-full" + (light ? " light" : "")}>
      <LogoMark size={size} />
      <span className="wordmark">Offer<b>Lane</b></span>
    </span>
  );
}
