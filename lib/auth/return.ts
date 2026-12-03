const destination =
  /^\/(?:a\/[a-zA-Z0-9_-]{1,100}|(?:r|claim)\/[a-zA-Z0-9_-]{1,100}|c\/[a-z0-9-]{1,48}(?:#reward-[a-zA-Z0-9_-]{1,100})?|account\/(?:security|center)|creator\/(?:overview|overlays|live|activities|rewards|audience(?:\/insights)?|community|integrations|protect|settings)|viewer\/(?:home|inventory|activity|profile|discover|following)|auth\/(?:welcome|continue))$/;
export function returnPath(value?: string | null) {
  return typeof value === "string" && destination.test(value) ? value : null;
}
