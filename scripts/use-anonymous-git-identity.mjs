import console from "node:console";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const name = "Glaux Engineering";
const email = "engineering@glauxagent.com";
export const identity = `${name} <${email}>`;

export function checkOverrides() {
  for (const role of ["AUTHOR", "COMMITTER"]) {
    for (const [field, expected] of Object.entries({
      NAME: name,
      EMAIL: email,
    })) {
      const key = `GIT_${role}_${field}`;
      if (process.env[key] !== undefined && process.env[key] !== expected) {
        console.error(
          `${key} is set in the environment and overrides the repository identity; unset it.`,
        );
        process.exitCode = 1;
      }
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = (...args) =>
    spawnSync("git", ["config", "--local", ...args], { encoding: "utf8" });
  for (const [key, value] of Object.entries({
    "user.name": name,
    "user.email": email,
    "core.hooksPath": ".githooks",
  })) {
    if (
      config(key, value).status !== 0 ||
      config("--get", key).stdout !== value + "\n"
    ) {
      console.error(
        `repository-local ${key} did not take; run inside the website checkout.`,
      );
      process.exitCode = 1;
    }
  }
  checkOverrides();
}
