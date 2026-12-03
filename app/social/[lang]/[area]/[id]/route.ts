import sharp from "sharp";
import { languages, type Language } from "@/lib/i18n/locale";
import { kindLabel, shareArt, shareInfo } from "@/lib/public/seo";

export const runtime = "nodejs";
const xml = (value: string) =>
  value
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&apos;",
        })[char]!,
    );
function titleLines(title: string) {
  const words = title.trim().split(/\s+/),
    lines: string[] = [];
  let current = "";
  for (const word of words) {
    const units = Array.from(word);
    let part = "";
    for (const unit of units) {
      part += unit;
      if (Array.from(part).length === 22) {
        if (current) lines.push(current);
        lines.push(part);
        current = "";
        part = "";
      }
    }
    if (!part) continue;
    if (current && Array.from(current + " " + part).length > 22) {
      lines.push(current);
      current = "";
    }
    current = current ? current + " " + part : part;
  }
  if (current) lines.push(current);
  return lines.length > 3
    ? [...lines.slice(0, 2), lines[2].slice(0, 19) + "…"]
    : lines;
}
export async function GET(
  _: Request,
  { params }: { params: Promise<{ lang: string; area: string; id: string }> },
) {
  const { lang, area, id } = await params;
  if (!languages.includes(lang as Language))
    return new Response(null, { status: 404 });
  const resource = await shareInfo([area, id]);
  if (!resource) return new Response(null, { status: 404 });
  const channel = resource.kind === "channel",
    accent = channel
      ? "#d6b1ff"
      : resource.kind === "poll"
        ? "#c5ed97"
        : resource.kind === "queue"
          ? "#a5caf6"
          : "#ffc38b";
  const bg = channel ? "#20182c" : "#131215";
  const art = await shareArt(resource.slug);
  const title = titleLines(resource.title)
    .map(
      (line, i) =>
        '<text x="54" y="' +
        (265 + i * 73) +
        '" font-size="55" font-weight="bold" letter-spacing="-2">' +
        xml(line) +
        "</text>",
    )
    .join("");
  const logo =
    '<path d="M8 3h16l-4 6H5zM4 11h22l-5 6H1zM9 19h24l-7 10H3z m18-16 6 6-4 6h-6l4-6-3-3z"/>';
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="' +
      bg +
      '"/><g fill="' +
      accent +
      '" transform="translate(52 48) scale(1.05)">' +
      logo +
      '</g><g font-family="sans-serif" fill="#fcf4ff"><text x="100" y="77" font-size="32" font-weight="bold">Backstage</text><text x="54" y="174" font-size="27" fill="' +
      accent +
      '">' +
      xml(kindLabel(resource.kind, lang as Language)) +
      "</text>" +
      title +
      '<path d="M54 485h632" stroke="#766b7f"/><text x="54" y="545" font-size="29">' +
      xml(
        channel
          ? "@" + resource.slug
          : Array.from(resource.host).slice(0, 32).join(""),
      ) +
      '</text></g><rect x="735" width="465" height="630" fill="' +
      accent +
      '"/><g transform="translate(744 138) scale(13)" fill="' +
      bg +
      '">' +
      logo +
      "</g></svg>",
  );
  let card = sharp(svg);
  if (art) {
    const side = await sharp(art, { limitInputPixels: 2_000_000 })
      .resize(465, 630, { fit: "cover" })
      .jpeg()
      .toBuffer();
    card = card.composite([{ input: side, left: 735, top: 0 }]);
  }
  const image = await card.png().toBuffer();
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
