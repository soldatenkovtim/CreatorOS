import type { CSSProperties } from "react";
import type { Reward } from "@/lib/contract";

type Props = {
  reward: Pick<Reward, "id" | "title" | "kind">;
  variant?: "wide" | "thumb";
  className?: string;
};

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
  return null;
}
