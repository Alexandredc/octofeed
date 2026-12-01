import * as React from "react";

export interface OrbitTopic {
  label: string;
  /** Couleur de la pastille : utiliser les tokens --cat-* (ex. "var(--cat-security)"). */
  color: string;
}

interface OrbitIllustrationProps {
  topics: OrbitTopic[];   // 1 à 6 sujets ; au-delà, seuls les 6 premiers sont affichés
  label: string;          // texte accessible
  className?: string;
}

const NAVY = "#0B1F4D";
const RING = "#1E3A8A";
const PILL = "#12307A";
const PILL_TEXT = "#DBEAFE";

const STARS: [number, number, number, string, number][] = [
  [-280, -300, 6, "#93C5FD", 0],
  [270, -250, 5, "#FFFFFF", 0.8],
  [300, 280, 6, "#93C5FD", 1.6],
  [-300, 250, 4, "#FFFFFF", 2.2],
  [-120, -330, 3, "#FFFFFF", 1.1],
];

function starPath(x: number, y: number, r: number) {
  const k = r * 0.3;
  return `M${x} ${y - r}L${x + k} ${y - k}L${x + r} ${y}L${x + k} ${y + k}L${x} ${y + r}L${x - k} ${y + k}L${x - r} ${y}L${x - k} ${y - k}Z`;
}

/** Logo Dôme animé : 3 bras qui ondulent, tête facettée, 2 yeux. Coordonnées 0–100. */
function Octopus() {
  const legs: [string, string, string][] = [
    ["18,52 34,52 22,86", "#3B82F6", "0s"],
    ["42,52 58,52 50,90", "#93C5FD", "0.2s"],
    ["66,52 82,52 78,86", "#3B82F6", "0.4s"],
  ];
  return (
    <>
      {legs.map(([points, fill, delay]) => (
        <polygon key={points} points={points} fill={fill} className="of-leg" style={{ animationDelay: delay }} />
      ))}
      <polygon points="50,12 18,52 50,52" fill="#60A5FA" />
      <polygon points="50,12 82,52 50,52" fill="#1D4ED8" />
      <circle cx="40" cy="40" r="4" fill="#FFFFFF" />
      <circle cx="60" cy="40" r="4" fill="#FFFFFF" />
    </>
  );
}

export function OrbitIllustration({ topics, label, className }: OrbitIllustrationProps) {
  const shown = topics.slice(0, 6);
  const step = 360 / Math.max(shown.length, 1);
  const orbitRadius = 230;

  return (
    <svg viewBox="-360 -371 720 742" role="img" aria-label={label} className={className} preserveAspectRatio="xMidYMid meet">
      <rect x="-360" y="-371" width="720" height="742" fill={NAVY} />
      <circle r="300" fill="none" stroke={RING} strokeWidth="1.5" strokeDasharray="4 10" />
      <circle r={orbitRadius} fill="none" stroke={RING} strokeWidth="1.5" />
      <circle r="150" fill={PILL} />
      <circle r="150" fill="none" stroke="#1D4ED8" strokeWidth="2" className="of-shimmer" />

      {/* Les pastilles tournent autour du centre ; chacune contre-tourne pour rester lisible. */}
      <g className="of-orbit">
        {shown.map((t, i) => {
          const a = (i * step * Math.PI) / 180;
          const x = Math.round(Math.cos(a) * orbitRadius);
          const y = Math.round(Math.sin(a) * orbitRadius);
          return (
            <g key={t.label} transform={`translate(${x} ${y})`}>
              <g className="of-counter">
                <rect x="-62" y="-20" width="124" height="40" rx="12" fill={PILL} stroke={RING} />
                <circle cx="-42" cy="0" r="6" fill={t.color} />
                <text x="-28" y="5" fontFamily="Geist, ui-sans-serif, sans-serif" fontSize="13" fontWeight="600" fill={PILL_TEXT}>
                  {t.label.length > 12 ? `${t.label.slice(0, 11)}…` : t.label}
                </text>
              </g>
            </g>
          );
        })}
      </g>

      {STARS.map(([x, y, r, c, d]) => (
        <path key={`${x}${y}`} d={starPath(x, y, r)} fill={c} className="of-twinkle" style={{ animationDelay: `${d}s` }} />
      ))}

      <g transform="translate(-105 -115) scale(2.1)">
        <g className="of-bob">
          <Octopus />
        </g>
      </g>
    </svg>
  );
}
