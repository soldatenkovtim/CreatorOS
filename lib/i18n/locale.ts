export const languages = ["ru", "en", "es", "fr", "de", "pt"] as const;
export type Language = (typeof languages)[number];
export function browserLanguage(header: string | null): Language {
  if (!header?.trim()) return "ru";
  const choices = header
    .split(",")
    .map((part, index) => {
      const [range, weight] = part
        .trim()
        .toLowerCase()
        .split(/\s*;\s*/);
      const q =
        weight === undefined
          ? 1
          : /^q=(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(weight)
            ? Number(weight.slice(2))
            : 0;
      return { base: range.split("-")[0], q, index };
    })
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const { base, q } of choices) {
    if (q > 0 && languages.includes(base as Language)) return base as Language;
  }
  return "en";
}
