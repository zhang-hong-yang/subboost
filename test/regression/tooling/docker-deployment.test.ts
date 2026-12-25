import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "subboost-docker-"));
  mkdirSync(join(root, "scripts"));
  for (const name of ["backup", "build", "compose", "deploy"]) {
    const file = `scripts/docker-${name}.sh`;
    copyFileSync(resolve(__dirname, "../../..", file), join(root, file));
  }
  writeFileSync(join(root, "docker"), `#!/usr/bin/env bash
echo "$*" >> calls
case "$*" in
  *pg_dump*) echo mock-dump ;;
  *pg_restore*) grep -q mock-dump && test -z "$FAIL_VERIFY" ;;
esac
`, { mode: 0o755 });
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function run(command: string) {
  const result = spawnSync("bash", ["-ec", 'export PATH="$PWD:$PATH" SUBBOOST_PROJECT=fixture SUBBOOST_ENV_FILE=.env.test\n' + command], {
    cwd: root, encoding: "utf8",
  });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout;
}

it("refuses to overwrite settings and deploys the configured image after a pull", () => {
  const output = run("scripts/docker-deploy.sh init");
  const env = readFileSync(join(root, ".env.test"), "utf8");
  const key = env.match(/^ENCRYPTION_KEY=([a-f0-9]{64})$/m)?.[1];
  expect(key).toBeTruthy();
  expect(output).not.toContain(key!);
  run("if scripts/docker-deploy.sh init; then exit 1; fi");
  expect(readFileSync(join(root, ".env.test"), "utf8")).toBe(env);
  run("scripts/docker-build.sh test:example && scripts/docker-deploy.sh pull");
  const calls = readFileSync(join(root, "calls"), "utf8");
  expect(calls).toContain("build -f local/Dockerfile -t test:example .");
  expect(calls).toContain("compose -p fixture --env-file .env.test -f local/docker-compose.image.yml pull app");
  expect(calls).toMatch(/pull app[\s\S]*up .* db[\s\S]*up .* app[\s\S]*health\/ready[\s\S]*up .* cron/);
});

it("publishes only verified backups paired with the original environment", () => {
  run("scripts/docker-deploy.sh init; if FAIL_VERIFY=1 scripts/docker-backup.sh; then exit 1; fi");
  const dir = join(root, "data/backups/fixture");
  expect(readdirSync(dir)).toEqual([]);
  run("scripts/docker-backup.sh");
  const backup = join(dir, readdirSync(dir)[0]);
  expect(readFileSync(join(backup, "database.dump"), "utf8")).toBe("mock-dump\n");
  expect(readFileSync(join(backup, "config.env"))).toEqual(readFileSync(join(root, ".env.test")));
  if (process.platform !== "win32") expect(statSync(join(backup, "config.env")).mode & 0o077).toBe(0);
});
