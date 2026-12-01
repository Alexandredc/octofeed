/** The Octofeed "Dôme" mark, from docs/design/design/logo/octofeed-mark.svg. */
export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <polygon points="50,12 18,52 50,52" fill="#60A5FA" />
      <polygon points="50,12 82,52 50,52" fill="#1D4ED8" />
      <polygon points="18,52 34,52 22,86" fill="#1D4ED8" />
      <polygon points="42,52 58,52 50,90" fill="#0B1F4D" />
      <polygon points="66,52 82,52 78,86" fill="#1D4ED8" />
      <circle cx="40" cy="40" r="4" fill="#FFFFFF" />
      <circle cx="60" cy="40" r="4" fill="#FFFFFF" />
    </svg>
  )
}
