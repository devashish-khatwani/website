import console from "node:console";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const root = "src/content";
if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
  console.error('Required content directory "src/content" is missing.');
  process.exit(1);
}

for (const file of readdirSync(root, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!file.isFile() || !/\.(mdx?|json|ya?ml)$/i.test(file.name)) continue;
  const path = join(file.parentPath, file.name);
  const lines = readFileSync(path, "utf8").split("\n");
  for (const [index, line] of lines.entries()) {
    for (const [term] of line.matchAll(
      /\b(Hermes|LiteLLM|ToolHive|SkillHub|Laminar|WorkOS)\b/gi,
    )) {
      console.log(
        `${path}:${index + 1} UI text names an internal codename "${term}". Use the Glaux product name; copy changes need the owner's OK.`,
      );
      process.exitCode = 1;
    }
  }
}
