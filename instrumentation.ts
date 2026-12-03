export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { configuration, validateConnections } =
      await import("./lib/integrations/twitch");
    if (configuration()) {
      try {
        const report = await validateConnections(true);
        if (report.failed)
          console.error("Twitch startup validation incomplete");
      } catch {
        console.error("Twitch startup validation unavailable");
      }
    }
  }
}
