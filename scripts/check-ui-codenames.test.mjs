import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { ESLint } from "eslint";

test("content must exist and use product names", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "website-content-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const check = () =>
    spawnSync("node", [resolve("scripts/check-ui-codenames.mjs")], {
      cwd,
      encoding: "utf8",
    });
  const missing = check();
  assert.equal(missing.status, 1);
  assert.match(
    missing.stderr,
    /Required content directory "src\/content" is missing/,
  );
  const blog = join(cwd, "src/content/blog");
  mkdirSync(blog, { recursive: true });
  const post = join(blog, "a.md");
  for (const name of ["Laminar", "Hermes"]) {
    writeFileSync(post, `# Glaux\n${name}`);
    const result = check();
    assert.equal(result.status, 1);
    assert.ok(
      result.stdout.includes(
        `a.md:2 UI text names an internal codename "${name}"`,
      ),
    );
    writeFileSync(post, "Control Tower and AI Gateway");
    assert.equal(check().status, 0);
  }
});

test("Astro lint checks text and labels, leaving code and tests alone", async () => {
  const eslint = new ESLint();
  async function lint(source, filePath = "src/pages/Fixture.astro") {
    const [result] = await eslint.lintText(source, { filePath });
    return result.messages.map((m) => m.ruleId);
  }
  const plant = '<h1>Laminar</h1><a aria-label="hermes">x</a>';
  assert.deepEqual(await lint(plant), [
    "no-restricted-syntax",
    "no-restricted-syntax",
  ]);
  assert.deepEqual(
    await lint(
      '<h1 title="Control Tower">AI Gateway</h1><!-- Hermes --><a href="/skillhub">Glaux</a>',
    ),
    [],
  );
  assert.deepEqual(await lint(plant, "src/pages/Fixture.test.astro"), []);
  for (const source of [
    "<img alt={`ToolHive`} />",
    "<span>{'SkillHub'}</span>",
    '<p title="litellm">Glaux</p>',
    "<b>{Astro.props.ok && 'WorkOS'}</b>",
  ]) {
    assert.deepEqual(await lint(source), ["no-restricted-syntax"]);
  }
});
