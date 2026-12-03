"use client";
import { useEffect, useRef, useState } from "react";

export function Photo({
  kind,
  onApply,
}: {
  kind: "avatar" | "cover";
  onApply: (value: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File | null>(null),
    [image, setImage] = useState<HTMLImageElement | null>(null),
    [error, setError] = useState(false);
  const [zoom, setZoom] = useState(1),
    [x, setX] = useState(50),
    [y, setY] = useState(50);
  useEffect(() => {
    setImage(null);
    if (!file) return;
    const src = URL.createObjectURL(file),
      img = new Image();
    let cancelled = false;
    img.onload = () => {
      if (!cancelled) setImage(img);
    };
    img.onerror = () => {
      if (!cancelled) setError(true);
    };
    img.src = src;
    return () => {
      cancelled = true;
      URL.revokeObjectURL(src);
    };
  }, [file]);
  useEffect(() => {
    const c = canvas.current,
      ctx = c?.getContext("2d");
    if (!c || !ctx || !image) return;
    const scale =
      Math.max(c.width / image.width, c.height / image.height) * zoom;
    ctx.fillStyle = "#17141a";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(
      image,
      ((c.width - image.width * scale) * x) / 100,
      ((c.height - image.height * scale) * y) / 100,
      image.width * scale,
      image.height * scale,
    );
  }, [image, x, y, zoom]);
  return (
    <div className="cs-photo">
      <label>
        {kind === "cover" ? "Загрузить обложку" : "Загрузить аватар"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const invalid =
              !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
              f.size > 8_000_000;
            setError(invalid);
            setFile(invalid ? null : f);
            setZoom(1);
            setX(50);
            setY(50);
            e.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert">Выберите JPG, PNG или WebP до 8 МБ.</p>}
      {image && (
        <>
          <canvas
            aria-label="Кадрирование"
            ref={canvas}
            width={kind === "cover" ? 900 : 240}
            height={kind === "cover" ? 360 : 240}
          />
          {(
            [
              ["Масштаб", zoom, setZoom, 1, 3, 0.05],
              ["По горизонтали", x, setX, 0, 100, 1],
              ["По вертикали", y, setY, 0, 100, 1],
            ] as const
          ).map(([label, value, set, min, max, step]) => (
            <label key={label}>
              {label}
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(e) => set(+e.target.value)}
              />
            </label>
          ))}
          <button
            type="button"
            onClick={() => {
              const c = canvas.current;
              if (!c) return;
              let output = c.toDataURL("image/jpeg", 0.85);
              for (const q of [0.65, 0.45, 0.28, 0.14]) {
                if (output.length <= 64000) break;
                output = c.toDataURL("image/jpeg", q);
              }
              if (output.length > 64000) {
                setError(true);
                return;
              }
              onApply(output);
              setFile(null);
            }}
          >
            Применить кадрирование
          </button>
        </>
      )}
    </div>
  );
}
