import type { CSSProperties } from "react";
import type { Reward } from "@/lib/contract";

type Props = {
  reward: Pick<Reward, "id" | "title" | "kind">;
  variant?: "wide" | "thumb";
  className?: string;
};

const papers = [
  ["#272136", "#9d79c7", "#e8d2ff"],
  ["#182a29", "#5a9c8b", "#caf2d8"],
  ["#30231e", "#c98d5d", "#fedaa3"],
  ["#202a3a", "#6f9cc9", "#cbdffa"],
  ["#2f2028", "#b17891", "#fad1e0"],
];
const fit: CSSProperties = {
  display: "block",
  width: "100%",
  height: "100%",
  objectFit: "cover",
};

export function RewardArt({ reward, className, variant = "thumb" }: Props) {
  const photos: Record<string, string> = {
    orbital: variant === "wide" ? "orbital-pass" : "ticket",
    keys: "keycap",
    night: "mixtape",
  };
  const photo = photos[reward.id];
  if (photo)
    return (
      <img
        alt=""
        className={className}
        style={fit}
        src={"/art/" + photo + ".jpg"}
      />
    );
  // Render an individual guilloche print from the campaign's opaque identifier.
  let hash = 2166136261;
  for (const char of reward.id)
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  const [ink, mid, light] = papers[hash % papers.length];
  const turn = (hash % 36) - 18;
  return (
    <svg
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      className={className}
      style={fit}
    >
      <rect width="320" height="180" fill={ink} />
      <g transform={`translate(160 90) rotate(${turn})`}>
        {Array.from({ length: 34 }, (_, i) => (
          <ellipse
            key={i}
            cx="0"
            cy="0"
            rx={93 + (hash % 20)}
            ry={23 + (hash % 13)}
            transform={`rotate(${i * 5.3})`}
            stroke={i % 6 === 0 ? light : mid}
            strokeWidth={i % 6 === 0 ? 1.5 : 0.9}
            fill="none"
          />
        ))}
        <path
          d="M-19 0 -7 -12 5 0 -7 12z M-2 0 10 -12 22 0 10 12z"
          fill={light}
        />
      </g>
      <path
        d="M12 32V12h20m256 0h20v20M12 148v20h20m256 0h20v-20"
        stroke={mid}
        fill="none"
      />
    </svg>
  );
}
