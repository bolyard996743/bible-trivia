import { expect, test } from "@playwright/test";

test("a child landing and settings do not mention an account", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "bible-trivia-age-gate-v1",
      JSON.stringify({ version: 1, bracket: "child", under13: true }),
    );
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Noble Bereans" })).toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Account" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("name-pronunciation")).toHaveText("(NO-bul buh-REE-unz)");
  await expect(page.getByTestId("name-meaning")).toHaveText(
    "The Bereans checked the Scriptures every day to see what was true. (See Acts 17:11)",
  );
  await expect(page.getByTestId("landing-note")).toHaveText("Your progress is saved on this device.");
  await expect(page.getByText(/create an account/i)).toHaveCount(0);
  await page.goto("/settings");
  await expect(page.getByText(/username cannot be changed/i)).toHaveCount(0);
  await expect(page.getByText(/create an account/i)).toHaveCount(0);
  await expect(page.getByTestId("child-local-only")).toHaveText("Your progress is saved on this device.");
});

test("play tabs stay on one row and the header menu holds the rest", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "bible-trivia-age-gate-v1",
      JSON.stringify({ version: 1, bracket: "adult", under13: false }),
    );
  });
  for (const width of [375, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "Home" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Play" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Bible" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "My Verses" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Account" })).toHaveCount(0);
    const tops = await nav.getByRole("link").evaluateAll((links) =>
      links.map((link) => Math.round(link.getBoundingClientRect().top)),
    );
    expect(tops).toHaveLength(4);
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
    const menu = page.getByRole("button", { name: "Menu" });
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await menu.click();
    const panel = page.getByRole("dialog", { name: "Menu" });
    await expect(panel.getByRole("link", { name: "Account" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "Leaderboards" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "Settings" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  }
});

test("the stage map lists Seed topics and hides later checklists", async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(
      "bible-trivia-age-gate-v1",
      JSON.stringify({ version: 1, bracket: "child", under13: true }),
    );
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        ageGroup: "child",
        mascot: "judah",
        soundOn: false,
        placementComplete: true,
        placement: { cycle: 1, tier: "foundation", earned: 0, possible: 1, stage: "Seed" },
        progress: {
          cycle: 1,
          tier: "foundation",
          stage: "Seed",
          masteredIds: [],
          streak: 0,
          bestStreak: 0,
          seasonMasteredCount: 0,
        },
        lastVisitedOn: "2026-10-29",
        celebration: null,
      }),
    );
  }, "bible-trivia-v1");
  await page.goto("/path");
  await expect(page.getByTestId("stage-map")).toBeVisible();
  await expect(page.getByTestId("badge-seed-creation")).toHaveAttribute("data-state", "empty");
  await expect(page.getByTestId("badge-seed-creation")).toHaveAttribute("href", "/play?badge=seed-creation");
  await expect(page.getByTestId("stage-block-sprout")).toHaveCount(0);
  await expect(page.getByText("Twelve Disciples")).toHaveCount(0);
});

test("choosing a mascot changes the theme immediately", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "bible-trivia-age-gate-v1",
      JSON.stringify({ version: 1, bracket: "child", under13: true }),
    );
  });
  await page.goto("/settings");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "default");
  await page.getByRole("radio", { name: /Hunter/ }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "hunter");
  await page.getByRole("radio", { name: /Agnes/ }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "agnes");
  await page.getByRole("radio", { name: /Judah/ }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "judah");
});
