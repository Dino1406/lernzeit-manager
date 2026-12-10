import type { DinoMood } from "@/lib/domain";

/**
 * „Lerni“, der Lern-Dino – eigenes Maskottchen des Lernzeit-Managers (SVG, keine externen Grafiken).
 * Die Stimmung zeigt auf einen Blick, wie es um die Lernserie steht.
 */
export function Dino({ mood, size = 120 }: { mood: DinoMood; size?: number }) {
  const body = "#34d399";
  const dark = "#059669";
  const belly = "#d1fae5";
  const sleepy = mood === "wartet";
  const sad = mood === "traurig";

  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`Lern-Dino Lerni: ${mood}`}>
      {/* Schatten */}
      <ellipse cx="58" cy="112" rx="34" ry="4" fill="#0f172a" opacity="0.08" />
      {/* Schwanz */}
      <path d="M30 84 C 14 86, 6 76, 4 64 C 12 74, 22 76, 34 72 Z" fill={body} />
      {/* Rückenzacken */}
      {[
        [38, 52],
        [46, 46],
        [55, 43],
        [64, 42],
      ].map(([x, y]) => (
        <path key={x} d={`M${x - 5} ${y + 6} L${x} ${y - 4} L${x + 5} ${y + 6} Z`} fill={dark} />
      ))}
      {/* Körper */}
      <ellipse cx="56" cy="80" rx="28" ry="26" fill={body} />
      <ellipse cx="62" cy="86" rx="16" ry="16" fill={belly} />
      {/* Beine */}
      <rect x="40" y="98" width="11" height="12" rx="5" fill={dark} />
      <rect x="62" y="98" width="11" height="12" rx="5" fill={dark} />
      {/* Kopf */}
      <ellipse cx="80" cy="46" rx="25" ry="21" fill={body} />
      <ellipse cx="96" cy="52" rx="10" ry="8" fill={body} />
      <circle cx="101" cy="49" r="1.3" fill={dark} />
      {/* Wangen */}
      <circle cx="88" cy="58" r="4" fill="#f9a8d4" opacity={sad ? 0.2 : 0.6} />
      {/* Augen */}
      {sleepy ? (
        <path d="M74 44 q5 4 10 0" stroke="#0f172a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      ) : (
        <>
          <circle cx="79" cy="43" r="6" fill="white" />
          <circle cx={sad ? 78 : 80} cy={sad ? 45 : 43} r="3.4" fill="#0f172a" />
          <circle cx={sad ? 79 : 81.4} cy={sad ? 43.6 : 41.6} r="1.2" fill="white" />
        </>
      )}
      {sad && <path d="M72 35 l10 3" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />}
      {/* Mund */}
      {sad ? (
        <path d="M84 62 q6 -5 12 0" stroke="#0f172a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      ) : mood === "wartet" ? (
        <circle cx="90" cy="60" r="2.2" fill="#0f172a" />
      ) : (
        <path d="M83 58 q7 7 14 0" stroke="#0f172a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      )}
      {/* Arme */}
      {mood === "neu" || mood === "stolz" ? (
        <>
          <path d="M72 74 q8 2 10 8" stroke={dark} strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M38 70 q-8 -8 -8 -20" stroke={dark} strokeWidth="5" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <path d="M72 74 q8 2 10 8" stroke={dark} strokeWidth="5" fill="none" strokeLinecap="round" />
      )}
      {/* Buch beim Lernen */}
      {mood === "froh" && (
        <g transform="translate(76 76) rotate(-10)">
          <rect x="0" y="0" width="20" height="14" rx="2" fill="#6366f1" />
          <rect x="9.3" y="0" width="1.4" height="14" fill="#c7d2fe" />
        </g>
      )}
      {/* Stimmungs-Extras */}
      {mood === "wartet" && (
        <text x="100" y="26" fontSize="13" fontWeight="700" fill="#64748b">
          z<tspan fontSize="10" dy="-6">z</tspan>
        </text>
      )}
      {sad && <path d="M76 52 q-2 5 0 7 q2 -2 0 -7" fill="#60a5fa" />}
      {mood === "stolz" && (
        <>
          <path d="M66 22 l4 -10 l5 7 l5 -9 l5 9 l5 -7 l4 10 Z" fill="#fbbf24" stroke="#d97706" strokeWidth="1" />
          <text x="10" y="30" fontSize="14">✨</text>
        </>
      )}
    </svg>
  );
}

export const DINO_TEXT: Record<DinoMood, (streak: number) => string> = {
  stolz: (n) => `Wahnsinn, ${n} Tage am Stück! Darauf bin ich richtig stolz.`,
  froh: (n) => (n > 1 ? `Super, heute schon gelernt! Tag ${n} deiner Serie.` : "Super, heute schon gelernt! Morgen geht’s weiter."),
  wartet: (n) => `Deine ${n}-Tage-Serie wartet auf dich. Schon 15 Minuten halten sie am Leben!`,
  traurig: () => "Deine Serie ist gerissen … Lass uns heute eine neue starten!",
  neu: () => "Hi, ich bin Lerni! Lerne 15 Minuten, dann startet deine erste Lernserie.",
};
