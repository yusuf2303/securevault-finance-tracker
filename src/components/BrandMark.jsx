// SecureVault logo: a friendly piggy-bank shield. Pure SVG, no external assets.
export default function BrandMark({ className = "brand-mark" }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sv-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b6cf6" />
          <stop offset="1" stopColor="#183fae" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#sv-mark)" />
      <path d="M24 9l12 4.6v9.2c0 8-5 13.8-12 16.6-7-2.8-12-8.6-12-16.6v-9.2z" fill="#ffffff" />
      <circle cx="24" cy="22" r="6.5" fill="#ffb020" />
      <path d="M24 18.5v7M21.8 20.2h3.4a1.5 1.5 0 0 1 0 3h-2.4a1.5 1.5 0 0 0 0 3h3.4" stroke="#7a4b00" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </svg>
  )
}
