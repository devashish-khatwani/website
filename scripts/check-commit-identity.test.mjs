import process from "node:process";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const checker = "scripts/check-commit-identity.mjs";
const setup = "scripts/use-anonymous-git-identity.mjs";
const wrong = "Synthetic Wrong";
const email = "wrong@example.invalid";
const trailer = `Co-authored-by: ${wrong} <${email}>`;

function repo(t) {
  const cwd = mkdtempSync(join(tmpdir(), "website-identity-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const global = join(cwd, ".gitconfig");
  writeFileSync(global, "# unchanged\n");
  const env = { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_GLOBAL: global };
  function run(args, overrides = {}, status = 0, pattern) {
    const result = spawnSync(args[0], args.slice(1), {
      cwd,
      env: { ...env, ...overrides },
      encoding: "utf8",
    });
    const output = result.stdout + result.stderr;
    assert.ok(
      !output.includes(wrong) && !output.includes(email),
      "identity leaked",
    );
    assert.equal(result.status, status);
    if (pattern) assert.match(output, pattern);
    return result.stdout.trim();
  }
  const git = (...args) => run(["git", ...args]);
  git("init", "-q", "-b", "main");
  for (const dir of ["scripts", ".githooks"]) mkdirSync(join(cwd, dir));
  for (const file of [checker, setup, ".githooks/commit-msg"])
    copyFileSync(file, join(cwd, file));
  git("config", "--local", "user.name", "Glaux Engineering");
  git("config", "--local", "user.email", "engineering@glauxagent.com");
  git("commit", "-qm", "base", "--allow-empty");
  git("switch", "-qc", "candidate");
  git("commit", "-qm", "clean", "--allow-empty");
  const check = ["node", checker, "main..HEAD"];
  run(check);
  return { git, run, check, global };
}

const commit = ["git", "commit", "--allow-empty", "-qm"];
for (const [label, overrides, message, pattern] of [
  [
    "author",
    { GIT_AUTHOR_NAME: wrong, GIT_AUTHOR_EMAIL: email },
    "change",
    /author is not/,
  ],
  ["committer", { GIT_COMMITTER_NAME: wrong }, "change", /committer is not/],
  ["trailer", {}, trailer, /message has a Co-authored-by trailer/],
  [
    "lowercase trailer",
    {},
    trailer.replace("Co-", "co-"),
    /message has a Co-authored-by trailer/,
  ],
]) {
  test(`range and hook reject ${label}`, (t) => {
    const { git, run, check } = repo(t);
    git("switch", "-qc", "plant");
    // A fresh clone can make commits before installing the hook.
    run([...commit, message], overrides);
    run(check, {}, 1, pattern);
    git("switch", "-q", "candidate");
    run(check);
    run(["node", setup]);
    run([...commit, message], overrides, 1, pattern);
    run([...commit, "restored"]);
    run(check);
  });
}

test("range includes merge committers", (t) => {
  const { git, run, check } = repo(t);
  git("switch", "-qc", "plant", "main");
  run(["git", "merge", "--no-ff", "-qm", "merge", "candidate"], {
    GIT_COMMITTER_EMAIL: email,
  });
  run(check, {}, 1, /committer is not/);
  git("switch", "-q", "candidate");
  run(check);
});

test("unknown range fails closed", (t) => {
  const { run, check } = repo(t);
  run(["node", checker, "missing..HEAD"], {}, 2, /cannot read commits/);
  run(check);
});

test("setup is local and overrides fail in setup and message mode", (t) => {
  const { git, run, check, global } = repo(t);
  git("config", "--local", "--unset", "user.name");
  git("config", "--local", "--unset", "user.email");
  run(["node", setup]);
  assert.ok(git("config", "--local", "user.name") === "Glaux Engineering");
  assert.ok(
    git("config", "--local", "user.email") === "engineering@glauxagent.com",
  );
  assert.equal(git("config", "--local", "core.hooksPath"), ".githooks");
  assert.equal(readFileSync(global, "utf8"), "# unchanged\n");
  for (const args of [
    ["node", setup],
    ["node", checker, "--message-file", ".git/COMMIT_EDITMSG"],
  ]) {
    run(
      args,
      { GIT_AUTHOR_NAME: wrong },
      1,
      /GIT_AUTHOR_NAME is set in the environment/,
    );
    run(args);
  }
  run(check);
});

test("Quality rejects a commit made before hook installation", (t) => {
  const { git, run } = repo(t);
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  const block = workflow
    .split("Commit identity (Glaux Engineering, no co-authors)")[1]
    .split("run: |")[1]
    .split("\n\n")[0];
  for (const event of ["pull_request", "push"]) {
    const script = block
      .replaceAll("${{ github.event_name }}", event)
      .replace(
        /\$\{\{ github\.(event\.before|event\.pull_request\.base\.sha) \}\}/g,
        "$base",
      )
      .replace(
        /\$\{\{ github\.(sha|event\.pull_request\.head\.sha) \}\}/g,
        "$head",
      );
    const ci = (status, pattern) =>
      run(
        ["sh", "-ec", script],
        { base: git("rev-parse", "main"), head: git("rev-parse", "HEAD") },
        status,
        pattern,
      );
    ci(0);
    git("switch", "-qc", event);
    run([...commit, "change"], { GIT_AUTHOR_NAME: wrong });
    ci(1, /author is not/);
    git("switch", "-q", "candidate");
    ci(0);
  }
});
