import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./assertions";

test("product overview keeps its metadata, shared example mocks, demo, and security link", async ({
  page,
}) => {
  await page.goto("/product/");
  await expect(page).toHaveTitle(/Product \| Glaux/u);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://www.glauxagent.com/product/",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "From question to useful outcome.",
  );
  const previews = page.getByRole("region", {
    name: "Glaux product previews",
    exact: true,
  });
  await expect(previews.locator("[data-mock-preview]")).toHaveCount(2);
  await expect(previews).toContainText("Example data");
  await expect(page.locator('img[src^="/product/"]')).toHaveCount(0);
  await expect(page.getByText(/real product capture/iu)).toHaveCount(0);
  await expect(
    page.getByRole("main").getByRole("link", { name: "Get a demo" }).first(),
  ).toHaveAttribute("href", "https://www.glauxagent.com/contact/");
  await expect(
    page.getByRole("link", { name: "Open technical details" }),
  ).toHaveAttribute("href", "/security/");
  await expect(
    page.locator("#desktop-app-mock").getByRole("heading", {
      name: "Glaux desktop app",
      level: 2,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Give it the work. See every step.", { exact: true }),
  ).toBeVisible();
});

test("product overview has no horizontal overflow at the requested widths", async ({
  page,
}) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/product/");
    await expectNoHorizontalOverflow(page);
  }
});

test("product hash opens Guardrails while the hero preview stays on Connected Tools", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/product/#feature-guardrails");
  await expect(page.locator('[data-pane="guardrails"]')).toBeVisible();
  await expect(page.locator("#admin-view")).toHaveAttribute(
    "aria-label",
    "Guardrails, with example data",
  );
  const preview = page.locator("[data-mock-preview='admin']");
  await expect(preview.locator('[aria-current="page"]')).toContainText(
    "Connected Tools",
  );
  await expect(preview).toContainText("Guardrails");
});

test("retired product captures are no longer published", async ({
  request,
}) => {
  for (const asset of ["desktop-start.webp", "desktop-start-mobile.webp"])
    expect((await request.get(`/product/${asset}`)).status()).toBe(404);
});
