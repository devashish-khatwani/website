import console from "node:console";
import process from "node:process";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { checkOverrides, identity } from "./use-anonymous-git-identity.mjs";

const [arg, file, extra] = process.argv.slice(2);

function reject(message) {
  console.error(message);
  process.exitCode = 1;
}

function check(commit, author, committer, message) {
  if (author !== identity) {
    reject(
      `${commit}: author is not "${identity}". Fix: node scripts/use-anonymous-git-identity.mjs, then git commit --amend --reset-author --no-edit (older commits: git rebase -x 'git commit --amend --reset-author --no-edit' <base>).`,
    );
  }
  if (committer !== identity) {
    reject(
      `${commit}: committer is not "${identity}". GitHub-made merge or squash commits are rejected; land through the Lander's fast-forward merge.`,
    );
  }
  if (/^\s*co-authored-by\s*:/im.test(message)) {
    reject(`${commit}: message has a Co-authored-by trailer; remove it.`);
  }
}

const git = (...args) =>
  execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
if (arg === "--message-file" && file && extra === undefined) {
  checkOverrides();
  try {
    const ident = (key) => git("var", key).replace(/ \d+ [+-]\d{4}\n$/, "");
    check(
      "commit",
      ident("GIT_AUTHOR_IDENT"),
      ident("GIT_COMMITTER_IDENT"),
      readFileSync(file, "utf8"),
    );
  } catch {
    reject("Cannot read commit identity or message.");
  }
} else {
  try {
    if (
      file !== undefined ||
      !/^[^.\s-]\S*?\.\.[^.\s]\S*$/.test(arg) ||
      arg.includes("...")
    )
      throw new Error();
    // NUL delimiters keep arbitrary message text inside its own record.
    const fields = git(
      "log",
      "-z",
      "--format=%H%x00%an <%ae>%x00%cn <%ce>%x00%B",
      arg,
      "--",
    ).split("\0");
    if (fields.pop() !== "" || fields.length % 4) throw new Error();
    for (let i = 0; i < fields.length; i += 4) {
      check(
        `commit ${fields[i].slice(0, 12)}`,
        fields[i + 1],
        fields[i + 2],
        fields[i + 3],
      );
    }
  } catch {
    console.error(
      `cannot read commits for ${arg}: fetch full history (actions/checkout fetch-depth: 0) and pass <base>..<head>.`,
    );
    process.exitCode = 2;
  }
}
