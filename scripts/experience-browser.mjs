import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";

// Invoked by experience-e2e on the same disposable server after real HTTP setup.
export async function capture({ base, owner, viewer, poll, queue, roulette }) {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
    headless: true,
  });
  const errors = [];
  const folder = path.resolve("screenshots/live-0.2");
  await mkdir(folder, { recursive: true });
  async function session(cookie, width, height) {
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: "reduce",
      locale: "ru-RU",
    });
    if (cookie)
      await context.addCookies([
        {
          name: "bs_session",
          value: cookie.slice("bs_session=".length),
          url: base,
        },
      ]);
    context.on("page", (p) =>
      p.on("pageerror", (error) => errors.push(error.message)),
    );
    return context;
  }
  async function visit(p, route) {
    const response = await p.goto(base + route);
    assert.equal(response.status(), 200, route);
    await p.evaluate(() => document.fonts.ready);
  }
  async function shot(p, file, transparent = false) {
    await p.locator("h1:visible").first().waitFor();
    await p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      await Promise.allSettled(
        document
          .getAnimations()
          .filter(
            (a) =>
              a.playState === "running" &&
              a.effect?.getTiming().iterations !== Infinity,
          )
          .map((a) => a.finished),
      );
    });
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    if (overflow > 1) {
      const outside = await p.locator("main *").evaluateAll((els) =>
        els
          .filter(
            (e) =>
              !e.closest("svg") &&
              e.getBoundingClientRect().right > innerWidth + 1,
          )
          .slice(0, 10)
          .map((e) => [e.tagName, e.className, e.textContent.slice(0, 25)]),
      );
      assert.fail(
        file +
          " horizontal overflow " +
          overflow +
          " " +
          JSON.stringify(outside),
      );
    }
    await p.screenshot({
      path: path.join(folder, file + ".png"),
      animations: "disabled",
      omitBackground: transparent,
    });
  }
  try {
    const author = await session(owner, 1440, 1000),
      fan = await session(viewer, 390, 844),
      guest = await session(null, 750, 450);
    const consolePage = await author.newPage(),
      publicPoll = await fan.newPage(),
      obs = await guest.newPage(),
      detail = await author.newPage();
    await visit(consolePage, "/creator/live");
    await consolePage
      .getByRole("link", {
        name: "Во что сыграем после перерыва?",
        exact: true,
      })
      .waitFor();
    await shot(consolePage, "console-desktop");
    await consolePage.setViewportSize({ width: 375, height: 812 });
    await shot(consolePage, "console-dock");
    await consolePage.setViewportSize({ width: 1440, height: 1000 });
    await visit(publicPoll, "/a/" + poll.id);
    await visit(obs, "/overlay/activity/" + poll.id);
    await visit(detail, "/creator/activities/" + poll.id);
    await publicPoll.getByRole("radio", { name: "Stardew Valley" }).check();
    await publicPoll.getByRole("button", { name: "Сохранить голос" }).click();
    for (const page of [detail, obs]) {
      await page
        .locator("li")
        .filter({ hasText: "Stardew Valley" })
        .filter({ hasText: "50%" })
        .first()
        .waitFor();
    }
    await publicPoll.reload();
    assert(
      await publicPoll
        .getByRole("radio", { name: "Stardew Valley" })
        .isChecked(),
    );
    await shot(publicPoll, "poll-mobile");
    await shot(obs, "poll-obs", true);

    await visit(detail, "/creator/activities/" + queue.id);
    await shot(detail, "queue-control");
    const publicQueue = await fan.newPage();
    await visit(publicQueue, "/a/" + queue.id);
    const ready = publicQueue.getByRole("button", { name: "Я готов" });
    await ready.waitFor();
    await shot(publicQueue, "queue-mobile");
    await ready.click();
    await publicQueue
      .getByText("Вы подтвердили готовность.", { exact: false })
      .first()
      .waitFor();
    await visit(obs, "/overlay/activity/" + queue.id);
    await shot(obs, "queue-obs", true);

    const catalog = await author.newPage(),
      home = await fan.newPage();
    await visit(catalog, "/creator/activities");
    await shot(catalog, "activity-catalog");
    await visit(home, "/viewer/home");
    await home
      .getByRole("heading", { name: "Мои участия", exact: true })
      .first()
      .waitFor();
    await shot(home, "viewer-feed");

    await consolePage
      .getByRole("button", { name: "Голосование", exact: true })
      .click();
    const modal = consolePage.getByRole("dialog");
    await modal
      .getByLabel("Вопрос", { exact: true })
      .fill("Какой режим выбираем?");
    await modal.getByLabel("Вариант 1", { exact: true }).fill("Кооператив");
    await modal.getByLabel("Вариант 2", { exact: true }).fill("Испытание");
    const submitted = consolePage.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/activities" &&
        r.request().method() === "POST",
    );
    await modal.getByRole("button", { name: "Запустить", exact: true }).click();
    const saved = await submitted;
    assert(saved.ok(), await saved.text());
    await consolePage
      .getByRole("link", { name: "Какой режим выбираем?", exact: true })
      .waitFor();
    await visit(publicPoll, "/r/" + roulette.id);
    await publicPoll
      .getByText("Участие подтверждено", { exact: false })
      .first()
      .waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Chrome passed: create from console, vote, synchronized OBS and control, reload, queue status, compact dock. Nine screenshots saved to screenshots/live-0.2.",
    );
  } finally {
    await browser.close();
  }
}
