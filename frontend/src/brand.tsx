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
      <rect width="40" height="40" rx="11" fill="#2046f5" />
      <path d="M11 31 L18 10 M29 31 L22 10" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".55" />
      <path d="M20 29v-3.5M20 21.5v-3M20 14v-2.5" stroke="#ffc83d" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M21.5 6.5h7l-2 2.2 2 2.3h-7z" fill="#ffc83d" />
      <path d="M21.5 6v8" stroke="#ffc83d" strokeWidth="1.6" strokeLinecap="round" />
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
