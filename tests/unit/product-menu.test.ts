import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { expect, test } from "vitest";
import ProductMenu from "../../src/components/ProductMenu.astro";

function groupLabels(html: string, groupName: string) {
  const group = html.match(
    new RegExp(
      `<section class="product-menu__group" aria-label="${groupName}">([\\s\\S]*?)</section>`,
      "u",
    ),
  );
  expect(group?.[1]).toBeTruthy();
  return [...(group?.[1] ?? "").matchAll(/<strong>([^<]+)<\/strong>/gu)].map(
    (match) => match[1],
  );
}

test("Product menu groups Connected Tools under Work after Skills", async () => {
  const container = await AstroContainer.create();
  const html = await container.renderToString(ProductMenu);

  expect(groupLabels(html, "Work")).toEqual([
    "Glaux desktop app",
    "Skills",
    "Connected Tools",
    "Cloud Agents",
  ]);
  expect(groupLabels(html, "Control")).toEqual([
    "People and Access",
    "Guardrails",
    "AI Gateway",
  ]);
  expect(html).toContain('href="/#feature-connected-tools"');
  expect(html).toContain('href="/#feature-skills"');
  expect(html).toContain('href="/#feature-cloud-agents"');
});
