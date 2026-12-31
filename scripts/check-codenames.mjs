import { spawnSync } from "node:child_process";
import console from "node:console";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import process from "node:process";
import { parseArgs } from "node:util";

const term =
  /hermes|lite[-_ .]?llm|tool[-_ ]?hive|skill[-_ ]?hub|laminar|lmnr|work[-_]?os/i;
const config = "scripts/codenames.json";
const baseline = "scripts/codenames-baseline.json";
const child = "hermes-copy";
const locks = new Set(
  "package-lock.json npm-shrinkwrap.json pnpm-lock.yaml yarn.lock bun.lock uv.lock poetry.lock Pipfile.lock go.sum Cargo.lock flake.lock Gemfile.lock composer.lock".split(
    " ",
  ),
);
const hash = (path) =>
  createHash("sha256").update(path).digest("hex").slice(0, 16);
const stat = (path) => lstatSync(path, { throwIfNoEntry: false });

function requireValid(ok, message) {
  if (!ok) throw new Error(message);
}
function fail(message) {
  console.error(message);
  process.exitCode = 1;
}
function runGit(args) {
  return spawnSync("git", args, {
    maxBuffer: 128 * 1024 * 1024,
    env: { ...process.env, GIT_NO_LAZY_FETCH: "1" },
  });
}
function gitBytes(...args) {
  const result = runGit(args);
  requireValid(result.status === 0, "Cannot read Git data (" + args[0] + ")");
  return result.stdout;
}
function git(...args) {
  return gitBytes(...args).toString();
}
function records(...args) {
  return git(...args)
    .split("\0")
    .slice(0, -1);
}
function json(data) {
  try {
    return JSON.parse(data.toString());
  } catch {
    throw new Error("Invalid codename JSON");
  }
}
function fields(obj, names) {
  return (
    obj &&
    typeof obj === "object" &&
    !Array.isArray(obj) &&
    Object.keys(obj).sort().join(" ") === names
  );
}
function rules(data) {
  const valid = (ok) => requireValid(ok, "Invalid exceptions in " + config);
  valid(
    fields(data, "exceptions version") &&
      data.version === 1 &&
      Array.isArray(data.exceptions),
  );
  const text = (value) => typeof value === "string" && value.trim().length > 0;
  const path = (value) =>
    text(value) &&
    !/[\\*?\0]/.test(value) &&
    value.split("/").every((s) => s && s !== "." && s !== "..");
  const exact = new Set(),
    dirs = [],
    literals = new Map();
  let through = -1;
  for (const entry of data.exceptions) {
    valid(text(entry?.reason));
    const { category, paths, dir, literal, appliedThrough } = entry;
    if (category === "vendored") {
      valid(
        fields(entry, "category dir reason") && path(dir) && dir.includes("/"),
      );
      dirs.push(dir + "/");
    } else if (category === "migration") {
      valid(
        fields(entry, "appliedThrough category dir reason") &&
          dir === "control-tower/migrations/versions" &&
          Number.isSafeInteger(appliedThrough) &&
          appliedThrough >= 0,
      );
      through = appliedThrough;
    } else {
      valid(Array.isArray(paths) && paths.length && paths.every(path));
      if (category === "upstream") {
        valid(fields(entry, "category literal paths reason") && text(literal));
        for (const file of paths)
          literals.set(file, [...(literals.get(file) ?? []), literal]);
      } else {
        valid(
          (["checker", "legal"].includes(category) ||
            (category === "lockfile" &&
              paths.every((file) => locks.has(basename(file))))) &&
            fields(entry, "category paths reason"),
        );
        for (const file of paths) exact.add(file);
      }
    }
  }
  return {
    literals,
    exempt(file) {
      const name = basename(file);
      return (
        exact.has(file) ||
        locks.has(name) ||
        /^(LICEN[CS]E|NOTICE|COPYING|THIRD[-_]PARTY[-_]NOTICES)(-[A-Za-z0-9.]+)?(\.(md|txt|rst))?$/.test(
          name,
        ) ||
        dirs.some((dir) => file.startsWith(dir)) ||
        (dirname(file) === "control-tower/migrations/versions" &&
          Number(name.match(/^\d+/)?.[0]) <= through)
      );
    },
  };
}

function validateBaseline(data) {
  const key = (h) => typeof h === "string" && /^[a-f0-9]{16}$/.test(h);
  requireValid(
    fields(data, "content generatedFrom paths version") &&
      data.version === 1 &&
      typeof data.generatedFrom === "string" &&
      /^[a-f0-9]{40}([a-f0-9]{24})?$/.test(data.generatedFrom) &&
      data.content &&
      typeof data.content === "object" &&
      !Array.isArray(data.content) &&
      Object.entries(data.content).every(
        ([h, n]) => key(h) && Number.isSafeInteger(n) && n > 0,
      ) &&
      Array.isArray(data.paths) &&
      data.paths.every(key),
    "Invalid " + baseline,
  );
  return data;
}

function matches(data, literals = []) {
  if (data.subarray(0, 8192).includes(0)) return [];
  const source = data.toString();
  const hits = [];
  let line = 1,
    cursor = 0;
  for (const match of source.matchAll(new RegExp(term, "gi"))) {
    const start = match.index,
      end = start + match[0].length;
    if (
      literals.some((literal) => {
        const at = source.lastIndexOf(literal, start);
        return at >= 0 && at + literal.length >= end;
      })
    )
      continue;
    for (; cursor < start; cursor++) if (source[cursor] === "\n") line++;
    hits.push(line + " " + match[0]);
  }
  return hits;
}

function prefixes(file) {
  const result = [];
  let prefix = "";
  for (const segment of file.split("/")) {
    prefix += segment;
    if (term.test(segment)) result.push(prefix);
    prefix += "/";
  }
  return result;
}

function compare(file, hits, allowed) {
  if (hits.length <= allowed) return;
  const kind = allowed ? "over legacy count" : "new";
  for (const hit of hits)
    console.error(
      `${file}:${hit} ${kind} (allowed ${allowed}, found ${hits.length})`,
    );
  process.exitCode = 1;
}

function scan(policy, links, allow) {
  // A tracked directory can have been replaced by an untracked link.
  const directories = new Map([[".", true]]);
  function directory(path) {
    if (!directories.has(path))
      directories.set(
        path,
        directory(dirname(path)) && stat(path)?.isDirectory(),
      );
    return directories.get(path);
  }
  const content = new Map(),
    paths = new Set(),
    known = new Set(allow?.paths);
  for (const file of records(
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
  )) {
    if (!directory(dirname(file))) continue;
    const link = links.has(file);
    const info = link ? null : stat(file);
    if (!link && !info) continue;
    const exempt = policy.exempt(file);
    for (const prefix of prefixes(file)) {
      if (exempt && prefix === file) continue;
      const key = hash(prefix);
      if (allow && !paths.has(key) && !known.has(key))
        fail(prefix + ": new codename path");
      paths.add(key);
    }
    if (exempt || link) continue;
    requireValid(info.isFile() || info.isSymbolicLink(), "Cannot read " + file);
    const data = info.isSymbolicLink()
      ? readlinkSync(file, "buffer")
      : readFileSync(file);
    const hits = matches(data, policy.literals.get(file));
    if (!hits.length) continue;
    const key = hash(file);
    content.set(key, hits.length);
    if (allow) compare(file, hits, allow.content[key] ?? 0);
  }
  return {
    version: 1,
    generatedFrom: git("rev-parse", "HEAD").trim(),
    content: Object.fromEntries([...content].sort()),
    paths: [...paths].sort(),
  };
}

function resolveBase(ref) {
  if (!ref) return;
  if (ref === "auto") {
    ref =
      process.env.CODENAMES_BASE ||
      runGit(["merge-base", "HEAD", "origin/main"]).stdout?.toString().trim() ||
      "main";
  }
  const result = runGit([
    "rev-parse",
    "--verify",
    "--end-of-options",
    ref + "^{commit}",
  ]);
  if (result.status === 0) return result.stdout.toString().trim();
  const message = "baseline growth check: NOT RUN (no base)";
  requireValid(process.env.CI === undefined, message);
  console.log(message);
}

function carry(data, renames) {
  const content = { ...data.content };
  for (const [from, to] of renames) {
    if (content[from] && !content[to]) {
      content[to] = content[from];
      Reflect.deleteProperty(content, from);
    }
  }
  return { ...data, content };
}
function checkGrowth(base, candidate, renames) {
  if (!git("ls-tree", base, "--", baseline)) {
    console.log("baseline growth check: initial rollout (no baseline at base)");
    return;
  }
  const old = validateBaseline(json(git("show", base + ":" + baseline)));
  const moved = carry(old, renames);
  for (const [key, count] of Object.entries(candidate.content)) {
    if (count > (old.content[key] ?? moved.content[key] ?? 0))
      fail("baseline growth: content " + key);
  }
  for (const [from, to] of renames)
    if (
      old.content[from] &&
      !old.content[to] &&
      candidate.content[from] &&
      candidate.content[to]
    )
      fail("baseline growth: duplicated rename " + to);
  const paths = new Set(old.paths);
  for (const key of candidate.paths)
    if (!paths.has(key)) fail("baseline growth: path " + key);
}

function entries(rows) {
  const files = new Map();
  for (const row of rows) {
    const tab = row.indexOf("\t");
    const [mode, , oid] = row.slice(0, tab).split(" ");
    files.set(row.slice(tab + 1), mode === "160000" ? null : oid);
  }
  return files;
}

// Compare blobs at the two pins without checking out either tree.
function checkPins(path, old, pin) {
  const dirs = [
    join(path, ".git"),
    git("rev-parse", "--git-path", "modules/" + path).trim(),
    join(git("rev-parse", "--git-common-dir").trim(), "modules", path),
  ];
  const dir = dirs.find(
    (d) =>
      stat(d) &&
      [old, pin].every(
        (id) =>
          runGit(["--git-dir=" + d, "cat-file", "-e", id + "^{commit}"])
            .status === 0,
      ),
  );
  requireValid(dir, path + ": changed pin, commits unavailable locally");
  const repo = "--git-dir=" + dir;
  const tree = (id) => entries(records(repo, "ls-tree", "-rz", id));
  const before = tree(old),
    after = tree(pin);
  const read = (id) => gitBytes(repo, "cat-file", "blob", id);
  const policy = (files) =>
    rules(
      files.get(config)
        ? json(read(files.get(config)))
        : { version: 1, exceptions: [] },
    );
  const previous = policy(before),
    current = policy(after);
  const known = new Set();
  for (const file of before.keys())
    for (const p of prefixes(file))
      if (p !== file || !previous.exempt(file)) known.add(p);
  for (const [file, id] of after) {
    if (id === before.get(file) && before.get(config) === after.get(config))
      continue;
    for (const p of prefixes(file))
      if (!known.has(p) && (p !== file || !current.exempt(file)))
        fail(path + "/" + p + ": new codename path");
    if (!id || current.exempt(file)) continue;
    const hits = matches(read(id), current.literals.get(file));
    if (!hits.length) continue;
    const allowed =
      before.get(file) && !previous.exempt(file)
        ? matches(read(before.get(file)), previous.literals.get(file)).length
        : 0;
    compare(path + "/" + file, hits, allowed);
  }
}

function submodules(links, base) {
  if (!links.size) return;
  requireValid(
    links.has(child) &&
      stat(child)?.isDirectory() &&
      stat(child + "/.git") &&
      stat(child + "/scripts")?.isDirectory() &&
      stat(child + "/scripts/check-codenames.mjs")?.isFile(),
    child + ": required submodule not initialized",
  );
  for (const [path, pin] of links) {
    const old = base
      ? git("ls-tree", base, "--", path).match(/^160000 commit (\w+)/)?.[1]
      : undefined;
    if (path === child) {
      requireValid(
        git("-C", path, "rev-parse", "HEAD").trim() === pin,
        path + ": checkout differs from pin",
      );
      const args = ["scripts/check-codenames.mjs"];
      if (old && old !== pin) {
        requireValid(
          runGit(["-C", path, "cat-file", "-e", old + "^{commit}"]).status ===
            0,
          path + ": previous pin unavailable locally",
        );
        args.push("--base", old);
      }
      const result = spawnSync(process.execPath, args, {
        cwd: path,
        stdio: "inherit",
      });
      requireValid(
        result.status === 0 || result.status === 1,
        path + ": checker unavailable",
      );
      if (result.status === 1) process.exitCode = 1;
    } else if (!base) console.log(path + ": pinned, no base, not scanned");
    else if (old === pin)
      console.log(path + ": pinned, unchanged, not scanned");
    else {
      requireValid(old, path + ": old pin unavailable");
      checkPins(path, old, pin);
    }
  }
}

function main() {
  process.chdir(git("rev-parse", "--show-toplevel").replace(/\n$/, ""));
  const { values: options } = parseArgs({
    options: {
      "write-baseline": { type: "boolean" },
      init: { type: "boolean" },
      base: { type: "string" },
    },
  });
  const write = options["write-baseline"];
  requireValid(!options.init || write, "--init requires --write-baseline");
  if (options.init && stat(baseline)) return fail("Baseline already exists");
  requireValid(
    stat("scripts")?.isDirectory() &&
      stat(config)?.isFile() &&
      (options.init || stat(baseline)?.isFile()),
    "Missing or invalid codename configuration or baseline",
  );
  const policy = rules(json(readFileSync(config)));
  const candidate = options.init
    ? undefined
    : validateBaseline(json(readFileSync(baseline)));
  const base = resolveBase(options.base);
  const renames = [];
  if (base) {
    const names = records(
      "diff",
      "-M",
      "--name-status",
      "-z",
      "--diff-filter=R",
      base,
      "--",
    );
    for (let i = 0; i < names.length; i += 3)
      renames.push([hash(names[i + 1]), hash(names[i + 2])]);
    if (candidate) checkGrowth(base, candidate, renames);
  }
  const links = new Map();
  for (const row of records("ls-files", "--stage", "-z")) {
    if (row.startsWith("160000 "))
      links.set(row.slice(row.indexOf("\t") + 1), row.split(" ")[1]);
  }
  const next = scan(
    policy,
    links,
    write && candidate ? carry(candidate, renames) : candidate,
  );
  submodules(links, base);
  if (write && !process.exitCode) {
    if (base && options.init) checkGrowth(base, next, renames);
    if (!process.exitCode)
      writeFileSync(baseline, JSON.stringify(next, null, 2) + "\n", {
        flag: options.init ? "wx" : "w",
      });
  }
}
try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
