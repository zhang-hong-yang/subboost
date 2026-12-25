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
  copyFileSync(resolve(__dirname, "../../../scripts/subboost.sh"), join(root, "scripts/subboost.sh"));
  writeFileSync(join(root, "docker"), `#!/usr/bin/env bash
echo "$*" >> calls
case "$*" in
  *'ps --status running --services') printf '%s\\n' db app cron ;;
  *'ps -q app') echo app-id ;;
  'inspect -f {{.Image}} app-id') echo original ;;
  'inspect -f {{.Config.Image}} app-id') echo subboost:local ;;
  *org.opencontainers.image.source*original) echo https://github.com/Example/fork ;;
  *org.opencontainers.image.source*) echo "https://github.com/\${SOURCE:-example/fork}" ;;
  *org.opencontainers.image.revision*) printf 'a%.0s' {1..40} ;;
  'image inspect -f {{.Id}} subboost:local') echo original ;;
  'image inspect -f {{.Id}} '*) echo candidate ;;
  pull*) test -z "$PULL_FAIL" ;;
  *'_prisma_migrations'*) if [[ -f migrated ]]; then echo v2; else echo v1; fi ;;
  *'up -d --no-deps --pull never app')
    if [[ -n "$SUBBOOST_IMAGE" && -n "$START_FAIL" ]]; then
      if [[ "$START_FAIL" == migrated ]]; then touch migrated; fi
      exit 1
    fi ;;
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

it("updates from fork GHCR only, preserves the env symlink and backs up before stopping cron", () => {
  run("scripts/docker-deploy.sh init; mv .env.test .env; ln -s .env .env.test; ln -s scripts/subboost.sh subboost");
  const before = readFileSync(join(root, ".env"), "utf8");
  run("SUBBOOST_IMAGE=ghcr.io/subboost/subboost:latest ./subboost update; test -L .env.test");
  const calls = readFileSync(join(root, "calls"), "utf8");
  expect(calls).toMatch(/pull ghcr.io\/example\/fork:latest[\s\S]*pg_restore[\s\S]*stop cron[\s\S]*up .* app/);
  expect(calls).not.toContain("ghcr.io/subboost/");
  expect(readFileSync(join(root, ".env"), "utf8")).toBe(before.replace("subboost:local", "ghcr.io/example/fork:sha-" + "a".repeat(40)));
});

it.each(["PULL_FAIL=1", "SOURCE=subboost/subboost", "FAIL_VERIFY=1"])("keeps services up on preflight failure (%s)", (failure) => {
  run(`scripts/docker-deploy.sh init; if ${failure} scripts/subboost.sh update; then exit 1; fi`);
  expect(readFileSync(join(root, "calls"), "utf8")).not.toMatch(/ stop | up -d /);
  expect(readFileSync(join(root, ".env.test"), "utf8")).toContain("SUBBOOST_IMAGE=subboost:local");
});

it.each(["unchanged", "migrated"])("only restarts the old image on unchanged migration history (%s)", (state) => {
  run(`scripts/docker-deploy.sh init; if START_FAIL=${state} scripts/subboost.sh update; then exit 1; fi`);
  const calls = readFileSync(join(root, "calls"), "utf8");
  expect(calls).toContain("stop cron app");
  expect(calls.match(/up -d --no-deps --pull never app/g)).toHaveLength(state === "unchanged" ? 2 : 1);
  expect(readFileSync(join(root, ".env.test"), "utf8")).toContain("SUBBOOST_IMAGE=subboost:local");
  expect(readdirSync(root).some((name) => name.includes(".update."))).toBe(false);
});

it("loads the local fork tag from a relative archive, without contacting a registry", () => {
  const image = "subboost-fork:sha-" + "a".repeat(40);
  run("scripts/docker-deploy.sh init; mkdir upload");
  writeFileSync(join(root, "upload/manifest.json"), JSON.stringify([{ RepoTags: [image] }]));
  run("cd upload; tar -czf test.tar.gz manifest.json; ../scripts/subboost.sh update test.tar.gz");
  expect(readFileSync(join(root, ".env.test"), "utf8")).toContain("SUBBOOST_IMAGE=" + image);
  const calls = readFileSync(join(root, "calls"), "utf8");
  expect(calls).toContain("load -i ");
  expect(calls).not.toContain("pull ghcr.io/");
});

it("rejects the upstream repository and unrelated offline tags before pull or load", () => {
  run("scripts/docker-deploy.sh init; echo SUBBOOST_FORK=SubBoost/subboost >> .env.test");
  run("if scripts/subboost.sh update; then exit 1; fi");
  writeFileSync(join(root, "manifest.json"), JSON.stringify([{ RepoTags: ["unrelated:latest"] }]));
  run("sed -i '/^SUBBOOST_FORK=/d' .env.test; tar -czf wrong.tar.gz manifest.json; if scripts/subboost.sh update wrong.tar.gz; then exit 1; fi");
  expect(readFileSync(join(root, "calls"), "utf8")).not.toMatch(/^pull |^load | stop /m);
});

it("initializes GHCR from a fork without replacing an existing installation", () => {
  run("if SUBBOOST_FORK=SubBoost/subboost scripts/docker-deploy.sh init; then exit 1; fi");
  run("if SUBBOOST_FORK='invalid name' scripts/docker-deploy.sh init; then exit 1; fi");
  run("SUBBOOST_FORK=Example/My-Fork scripts/docker-deploy.sh init");
  const env = readFileSync(join(root, ".env.test"), "utf8");
  expect(env).toContain("SUBBOOST_IMAGE=ghcr.io/example/my-fork:latest\n");
  run("if SUBBOOST_FORK=another/fork scripts/docker-deploy.sh init; then exit 1; fi");
  expect(readFileSync(join(root, ".env.test"), "utf8")).toBe(env);
});
