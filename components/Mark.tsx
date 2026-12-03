import type { SVGProps } from "react";

/** Cut corners and stepped counters echo the folds of a laminated stage pass. */
const silhouettes = {
  live: "M2 5h20v13H2z M5 8v7h14V8z M7 11h2l2-2 2 4 2-2h3v2h-2l-3 3-2-4-1 1H7z M8 20h8v2H8z",
  overlays:"M2 3h20v14H2z M5 6v8h14V6z M7 19h10v2H7z",
  activities: "M3 4h15v3H3z M6 10h15v3H6z M3 16h15v3H3z",
  overview: "M3 4h9v7H3z M14 4h7v3l-3 3h-4z M3 13h9v7H3z M14 12h7v8h-7z",
  rewards:
    "M2 6h20v4a2 2 0 0 0 0 4v4H2v-4a2 2 0 0 0 0-4z M14 7.5v2h1.4v-2z M14 11v2h1.4v-2z M14 14.5v2h1.4v-2z",
  audience:
    "M3 5h6l2 2v3l-2 2H5l-2-2z M2 15l4-2h3l4 3v4H2z M14 4h5l2 2v4l-2 2h-4l-2-2V6z M14 14h5l3 2v4h-7v-4z",
  protect:
    "m12 2 9 3v7c0 4-4.5 8-9 10-4.5-2-9-6-9-10V5z M12 5v13c3.5-2.4 6-4.8 6-7V7z",
  community:
    "M2 4h20v12l-4 3h-5l-5 4v-4H2z M6 8v6h2V8z M11 7v8h2V7z M16 9v4h2V9z",
  integrations:
    "m3 7 4-4h5v4H9l-3 3v2H2V9z M9 10l5-5 3 3-5 5z M12 17h3l3-3v-2h4v3l-6 6h-4z M7 16l5-5 3 3-5 5z",
  inventory: "M3 5h18l2 5H1z M3 12h18v8H3z M9 14v2h6v-2z",
  discover:
    "m12 1 3.3 7.7L23 12l-7.7 3.3L12 23l-3.3-7.7L1 12l7.7-3.3z M12 7l-4.8 5H12v5l4.8-5H12z",
  automations: "M12 2h8l-6 8h7L7 23l4-10H4z",
  profile: "M7 3h9l2 3v4l-3 3H9l-3-3V6z M2 21v-3l5-4h10l5 4v3z",
  settings: "M3 5h8V3h4v2h6v3h-6v2h-4V8H3z M3 15h4v-3h4v3h10v3H11v3H7v-3H3z",
  following: "M4 3h16v18l-8-5-8 5z M8 6v3h8V6z",
  activity: "M2 6h13v3H2z M8 11h14v3H8z M2 16h13v3H2z",
  home: "m2 10 10-8 10 8v10h-8v-6h-4v6H2z",
};
export type MarkName = keyof typeof silhouettes;
export function Mark({
  name,
  size = 20,
  ...props
}: { name: MarkName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      {...props}
    >
      <path fillRule="evenodd" d={silhouettes[name]} />
    </svg>
  );
}
