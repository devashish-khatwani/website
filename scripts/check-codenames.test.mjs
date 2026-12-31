import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import process from "node:process";
import test from "node:test";
import { URL } from "node:url";

const checker = "scripts/check-codenames.mjs";
const baseline = "scripts/codenames-baseline.json";
const config = "scripts/codenames.json";
const required = "hermes-copy";
const write = "--write-baseline";
const base = ["--base", "HEAD"];
const env = { ...process.env };
delete env.CI;
delete env.CODENAMES_BASE;

function repo(t, cwd = mkdtempSync(join(tmpdir(), "ratchet-"))) {
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "scripts"), { recursive: true });
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const put = (path, data) => {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), data);
  };
  const commit = () => {
    git("add", ".");
    git(
      "-c",
      "user.name=Glaux Engineering",
      "-c",
      "user.email=engineering@glauxagent.com",
      "commit",
      "-qm",
      "snapshot",
    );
    return git("rev-parse", "HEAD");
  };
  const check = (status, args = [], extra = {}) => {
    const result = spawnSync(process.execPath, [checker, ...args], {
      cwd,
      encoding: "utf8",
      env: { ...env, ...extra },
    });
    const output = result.stdout + result.stderr;
    assert.equal(result.status, status, output);
    return output;
  };
  const configure = (...entries) =>
    put(
      config,
      JSON.stringify({
        version: 1,
        exceptions: [
          {
            category: "checker",
            paths: [checker, config, baseline],
            reason: "checker data",
          },
          ...entries.map((entry) => ({ reason: "fixture", ...entry })),
        ],
      }),
    );
  git("init", "-q", "-b", "topic");
  copyFileSync(
    new URL("./check-codenames.mjs", import.meta.url),
    join(cwd, checker),
  );
  configure();
  commit();
  const init = () => {
    check(0, [write, "--init"]);
    return commit();
  };
  return { cwd, git, put, commit, check, configure, init };
}

test("clean tree passes and every spelling is reported across surfaces without source", (t) => {
  const { init, put, check } = repo(t);
  init();
  check(0, base);
  const terms = [
    "HERMES",
    "LiteLLM",
    "lite-llm",
    "lite_llm",
    "lite llm",
    "lite.llm",
    "ToolHive",
    "tool_hive",
    "tool-hive",
    "tool hive",
    "SkillHub",
    "skill-hub",
    "skill_hub",
    "skill hub",
    "Laminar",
    "lmnr",
    "WorkOS",
    "work-os",
    "work_os",
  ];
  const plants = {
    "ui.ts": 'title = "N"',
    "code.py": "NClient",
    "notes.js": "// N_HOME",
    "tests/a.js": "check(N)",
    "fixtures/data": "@N-ai",
  };
  for (const [path, pattern] of Object.entries(plants))
    put(
      path,
      "private-marker\n" +
        terms.map((term) => pattern.replace("N", term)).join("\n"),
    );
  const output = check(1);
  assert.doesNotMatch(output, /private-marker|_HOME|Client/);
  for (const path of Object.keys(plants))
    terms.forEach((term, i) =>
      assert.ok(
        output.includes(path + ":" + (i + 2) + " " + term + " "),
        path + " " + term,
      ),
    );
  assert.match(output, /new.*allowed 0, found 19/);
});

test("running from apps/desktop scans files outside that directory", (t) => {
  const { cwd, init, put } = repo(t);
  put("apps/desktop/index.js", "");
  init();
  put("docs/example.md", "Hermes");
  const result = spawnSync(process.execPath, ["../../" + checker, ...base], {
    cwd: join(cwd, "apps/desktop"),
    encoding: "utf8",
    env,
  });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /docs\/example\.md:1 Hermes/);
});

test("legal basenames exempt notices but still scan similarly named code", (t) => {
  const { init, put, check } = repo(t);
  init();
  put("NOTICE.txt", "Hermes");
  put("LICENSE.md", "Hermes");
  check(0);
  put("NOTICE-hermes", "Hermes");
  put("NOTICE-hermes.md", "Hermes");
  put("NOTICE_banner.tsx", "Hermes");
  put("LICENSE_check.py", "WorkOS");
  const output = check(1);
  assert.match(output, /NOTICE-hermes: new codename path/);
  assert.match(output, /NOTICE-hermes\.md:1 Hermes/);
  assert.match(output, /NOTICE_banner\.tsx:1 Hermes/);
  assert.match(output, /LICENSE_check\.py:1 WorkOS/);
});

test("legacy directories admit new neutral files only", (t) => {
  const { init, put, check } = repo(t);
  put("hermes/old", "");
  init();
  put("hermes/new", "");
  check(0);
  put("hermes/lmnr.py", "");
  put("other/skill-hub/a", "");
  const output = check(1);
  assert.match(output, /hermes\/lmnr.py/);
  assert.match(output, /other\/skill-hub/);
  check(1, [write]);
});

test("counts cannot duplicate, transfer or regrow after pruning", (t) => {
  const { init, put, check } = repo(t);
  put("a", "Hermes Hermes");
  init();
  put("a", "Hermes Hermes Hermes");
  assert.match(check(1), /a:1 Hermes .*allowed 2, found 3/);
  check(1, [write]);
  put("a", "Hermes");
  put("b", "workos");
  assert.match(check(1), /b:1 workos/);
  put("b", "");
  check(0);
  check(0, [write]);
  put("a", "Hermes Hermes");
  assert.match(check(1), /allowed 1, found 2/);
});

test("only detected renames carry content without increases", (t) => {
  const { init, put, git, check } = repo(t);
  const text = "legacy\n".repeat(30) + "Hermes\n";
  put("old", text);
  init();
  git("mv", "old", "new");
  check(1, [write]);
  put("new", text + "workos");
  assert.match(check(1, [write, ...base]), /new:32 workos/);
  put("new", text);
  check(0, [write, ...base]);
  check(0, base);
  git("mv", "new", "hermes.js");
  assert.match(check(1, [write, ...base]), /hermes.js/);
});

test("baseline cannot be reinitialized or inflated", (t) => {
  const { init, put, cwd, check } = repo(t);
  put("a", "lmnr");
  init();
  check(1, [write, "--init"]);
  const data = JSON.parse(readFileSync(join(cwd, baseline)));
  const key = Object.keys(data.content)[0];
  for (const edit of [
    { content: { [key]: 2 } },
    { content: { ...data.content, aaaaaaaaaaaaaaaa: 1 } },
    { paths: ["aaaaaaaaaaaaaaaa"] },
  ]) {
    put(baseline, JSON.stringify({ ...data, ...edit }));
    assert.match(check(1, base), /baseline growth/);
  }
});

test("exceptions respect literal, path and migration boundaries", (t) => {
  const { init, configure, put, check } = repo(t);
  init();
  const dir = "control-tower/migrations/versions";
  configure(
    { category: "upstream", paths: ["client"], literal: "from litellm" },
    { category: "migration", dir, appliedThrough: 23 },
    { category: "vendored", dir: "lib/vendor" },
  );
  for (const path of [
    "lib/vendor/a",
    "NOTICE",
    "package-lock.json",
    dir + "/0023_lmnr.sql",
  ])
    put(path, "Hermes");
  put("client", "from litellm");
  check(0);
  put("client", "from litellm litellm\nfrom LiteLLM");
  put("other", "from litellm");
  put(dir + "/0024.sql", "toolhive");
  put("lib/vendor2/a", "lmnr");
  const output = check(1);
  assert.match(output, /client:1 litellm .*found 2/);
  assert.match(output, /client:2 LiteLLM/);
  assert.match(output, /other:1 litellm/);
  assert.match(output, /0024.sql:1 toolhive/);
  assert.match(output, /vendor2\/a:1 lmnr/);
});

test("scan untracked files and link text, ignore missing, ignored and binary content", (t) => {
  const { cwd, init, put, check } = repo(t);
  put(".gitignore", "ignored\n");
  put("missing", "");
  put("folder/file", "");
  init();
  rmSync(join(cwd, "missing"));
  put("ignored", "WorkOS");
  renameSync(join(cwd, "folder"), join(cwd, ".git/stored"));
  put(".git/stored/file", "WorkOS");
  symlinkSync(".git/stored", join(cwd, "folder"));
  symlinkSync("ignored", join(cwd, "link"));
  put("binary", "Hermes\0");
  check(0);
  symlinkSync("laminar", join(cwd, "bad"));
  put("untracked", "lmnr");
  put("workos.bin", "\0Hermes");
  const output = check(1);
  assert.match(output, /bad:1 laminar/);
  assert.match(output, /untracked:1 lmnr/);
  assert.match(output, /workos.bin/);
  assert.doesNotMatch(output, /Hermes/);
});

test("bad config and unresolved CI base fail closed", (t) => {
  const { init, put, configure, check } = repo(t);
  init();
  const auto = ["--base", "auto"];
  assert.match(check(0, auto), /NOT RUN \(no base\)/);
  check(2, auto, { CI: "1" });
  check(0, auto, { CI: "1", CODENAMES_BASE: "HEAD" });
  put(config, '{"version":1,"exceptions":[],"unknown":1}');
  check(2);
  for (const entry of [
    { category: "other" },
    { category: "checker", paths: ["x"], extra: true },
    ...["", ".", "src", "src/.."].map((dir) => ({ category: "vendored", dir })),
  ]) {
    configure(entry);
    check(2);
  }
});

test("parent requires initialized checker and enforces changed pinned trees", (t) => {
  const { cwd, git, init, check } = repo(t);
  const child = repo(t, join(cwd, required));
  const pin = child.init();
  const other = "skillhub-copy";
  const link = (path, sha) =>
    git("update-index", "--add", "--cacheinfo", "160000," + sha + "," + path);
  link(required, pin);
  link(other, pin);
  mkdirSync(join(cwd, other));
  init();
  assert.ok(
    check(0, base).includes(other + ": pinned, unchanged, not scanned"),
  );
  child.put("child", "workos");
  child.put("laminar/new", "");
  const next = child.commit();
  link(required, next);
  assert.match(check(1, base), /child:1 workos/);
  child.git("checkout", "-q", pin);
  link(required, pin);
  link(other, next);
  assert.match(check(2, base), /skillhub-copy/);
  child.git("clone", "-q", "--bare", ".", join(cwd, ".git/modules", other));
  const output = check(1, base);
  assert.match(output, /skillhub-copy\/child:1 workos/);
  assert.match(output, /skillhub-copy\/laminar: new codename path/);
  renameSync(join(cwd, required), join(cwd, ".git/away"));
  assert.match(check(2, base), /hermes-copy/);
});

if (
  execFileSync("git", ["ls-files", "--stage", "--", required], {
    encoding: "utf8",
  }).startsWith("160000 ")
) {
  test("parent and required child ship identical checkers", () => {
    assert.deepEqual(
      readFileSync(checker),
      readFileSync(join(required, checker)),
    );
  });
}
