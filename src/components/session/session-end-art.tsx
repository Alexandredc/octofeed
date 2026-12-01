/**
 * Animated scene of the end of a session: the Dôme mascot floats inside a ring that closes,
 * the cards read pile up beside it, then a check pops. Each element rests on its final state,
 * so with reduced motion the scene is simply still (see `.session-end-art` in styles.css).
 */
export function SessionEndArt() {
  const ring = 2 * Math.PI * 70
  return (
    <svg viewBox="0 0 320 190" className="session-end-art h-auto w-full max-w-[320px]" aria-hidden="true">
      <circle cx="160" cy="95" r="66" fill="var(--brand-soft)" />
      <circle cx="160" cy="95" r="70" fill="none" stroke="var(--brand-border)" strokeWidth="3" />
      <circle
        className="se-ring"
        cx="160"
        cy="95"
        r="70"
        fill="none"
        stroke="var(--primary)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={ring}
        transform="rotate(-90 160 95)"
        style={{ '--se-ring': ring } as React.CSSProperties}
      />

      <g className="se-cards">
        {[0, 1, 2].map((i) => (
          <g key={i} className="se-card" style={{ '--se-i': i } as React.CSSProperties}>
            <g transform={`translate(${240 + i * 5} ${118 - i * 9}) rotate(${-6 + i * 5})`}>
              <rect width="56" height="40" rx="7" fill="var(--card)" stroke="var(--border)" />
              <rect x="8" y="9" width="30" height="5" rx="2.5" fill="var(--brand-border)" />
              <rect x="8" y="19" width="40" height="4" rx="2" fill="var(--muted)" />
              <rect x="8" y="27" width="24" height="4" rx="2" fill="var(--muted)" />
            </g>
          </g>
        ))}
      </g>

      <g className="se-float">
        <g transform="translate(118 50) scale(0.84)">
          <polygon points="50,12 18,52 50,52" fill="#60A5FA" />
          <polygon points="50,12 82,52 50,52" fill="#1D4ED8" />
          <g className="se-tentacles">
            <polygon points="18,52 34,52 22,86" fill="#1D4ED8" />
            <polygon points="42,52 58,52 50,90" fill="#0B1F4D" />
            <polygon points="66,52 82,52 78,86" fill="#1D4ED8" />
          </g>
          <g className="se-eyes">
            <circle cx="40" cy="40" r="4" fill="#FFFFFF" />
            <circle cx="60" cy="40" r="4" fill="#FFFFFF" />
          </g>
        </g>
      </g>

      <g className="se-check">
        <circle cx="78" cy="58" r="15" fill="var(--primary)" />
        <path d="M71 58.5l4.8 4.8L85 54" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {SPARKS.map(([x, y, size, color], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${size})`}>
          <path
            className="se-spark"
            style={{ '--se-i': i } as React.CSSProperties}
            d="M0 -6 Q1 -1 6 0 Q1 1 0 6 Q-1 1 -6 0 Q-1 -1 0 -6Z"
            fill={color}
          />
        </g>
      ))}
    </svg>
  )
}

const SPARKS: [number, number, number, string][] = [
  [52, 118, 0.9, '#60A5FA'],
  [104, 24, 0.7, 'var(--primary)'],
  [222, 34, 1, '#60A5FA'],
  [276, 70, 0.6, 'var(--primary)'],
  [96, 160, 0.6, '#0B1F4D'],
  [214, 168, 0.8, '#60A5FA'],
]
