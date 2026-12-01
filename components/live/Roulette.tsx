"use client";
import { useEffect, useRef } from "react";
import { angleAt, wheelGeometry } from "./rouletteMath";
import type { LiveEntry, LiveResult } from "@/lib/live/types";

type Props = {
  entries: LiveEntry[];
  result?: LiveResult;
  offset: number;
  compact?: boolean;
};
const TAU = Math.PI * 2;
const palette = [
  "#5b3782",
  "#35273e",
  "#77529b",
  "#302534",
  "#513b63",
  "#403048",
];
function point(angle: number, radius: number) {
  return [Math.sin(angle) * radius, -Math.cos(angle) * radius].join(",");
}

/** The wheel only displays a sample. The server selects from all eligible entries. */
export function Roulette({ entries, result, offset, compact = false }: Props) {
  const rotor = useRef<SVGGElement>(null);
  const { items, slots, target } = wheelGeometry(entries, result);
  const start = result ? Date.parse(result.created) : 0,
    end = result ? Date.parse(result.revealAt) : 0;
  useEffect(() => {
    const node = rotor.current;
    if (!node) return;
    let frame = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    function paint() {
      const now = Date.now() + offset;
      node!.setAttribute(
        "transform",
        "rotate(" + angleAt(target, start, end, now, reduced.matches) + ")",
      );
      if (now < end) frame = requestAnimationFrame(paint);
    }
    paint();
    return () => cancelAnimationFrame(frame);
  }, [start, end, offset, target]);
  return (
    <div className={"live-wheel" + (compact ? " compact-wheel" : "")}>
      <svg
        viewBox="-121 -121 242 242"
        role="img"
        aria-label="Рулетка участников"
      >
        <circle r="114" fill="#141116" stroke="#76677f" strokeWidth="1.2" />
        <circle
          r="109"
          fill="none"
          stroke="#b09cbf"
          strokeWidth="2"
          strokeDasharray="1.25 6.99"
        />
        <g ref={rotor}>
          {Array.from({ length: slots }, (_, i) => {
            const a = (i / slots) * TAU,
              b = ((i + 1) / slots) * TAU,
              mid = ((i + 0.5) * 360) / slots;
            const name = items[i]?.name;
            return (
              <g key={i}>
                <path
                  d={
                    "M0,0 L" +
                    point(a, 104) +
                    " A104,104 0 0,1 " +
                    point(b, 104) +
                    " Z"
                  }
                  fill={
                    name
                      ? palette[i % palette.length]
                      : i % 2 === 0
                        ? "#29232e"
                        : "#302835"
                  }
                  stroke="#b6a7c0"
                  strokeOpacity=".27"
                  strokeWidth=".5"
                />
                {name && (
                  <g transform={"rotate(" + mid + ")"}>
                    <text
                      transform="translate(0,-75) rotate(-90)"
                      textAnchor="middle"
                      fill="#fff5ff"
                      fontSize="7.5"
                      fontFamily="Rubik, sans-serif"
                    >
                      {Array.from(name).length > 12
                        ? Array.from(name).slice(0, 11).join("") + "…"
                        : name}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
        <circle r="30" fill="#161218" stroke="#af98c1" strokeWidth="1.4" />
        <path
          d="M-9-10H7L3-4H-12ZM-13-2H10L5 4H-16ZM-8 6H14L9 12H-13Z"
          fill="#c69eff"
        />
        <path d="M-7-119h14L0-101z" fill="#fcf4ff" stroke="#291e30" />
      </svg>
    </div>
  );
}
