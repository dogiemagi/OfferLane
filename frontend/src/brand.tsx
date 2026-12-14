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
        <linearGradient id="olg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3d6bff" />
          <stop offset="1" stopColor="#1d3fd8" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#olg)" />
      {/* A check mark that rises into an arrow: "you got the offer" */}
      <path d="M10.5 21.5 L17 28 L29.5 14" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M23.5 12.5 L31 11 L29.8 18.6 Z" fill="#fff" />
      <circle cx="30.5" cy="29.5" r="2.6" fill="#ffc83d" />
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
