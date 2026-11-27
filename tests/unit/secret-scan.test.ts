import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const script = resolve(import.meta.dirname, "../../scripts/secret-scan.sh");
// Fake keys assembled at runtime so this file itself never contains a matching string.
const k = (prefix: string, body: string) => prefix + body;
const FAKES = {
  stripe: k("sk_live_", "a".repeat(24)),
  resend: k("re_", "AbCd1234_efGH5678ijKL9012"),
  supabase: k("sb_secret_", "Zz9_".repeat(8)),
  anthropic: k("sk-ant-", "api03-" + "x".repeat(30)),
  jwtEs256: k("eyJhbGciOi", "JFUzI1NiIsInR5cCI6IkpXVCJ9") + "." + k("eyJ", "zdWIiOiIxMjM0NTY3ODkwIiwicm9sZSI6InNlcnZpY2Vfcm9sZSJ9abc"),
};

let dir = "";
function repo(files: Record<string, string>): string {
  dir = mkdtempSync(join(tmpdir(), "scan-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
  return dir;
}
const scan = (cwd: string) => spawnSync("bash", [script], { env: { ...process.env, SCAN_DIR: cwd }, encoding: "utf8" });

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe("secret scan", () => {
  it("passes a clean repo", () => {
    expect(scan(repo({ "a.ts": "const x = 1;" })).status).toBe(0);
  });

  for (const [name, key] of Object.entries(FAKES)) {
    it(`catches a ${name} key and redacts it in the output`, () => {
      const r = scan(repo({ "config.ts": `const key = "${key}";` }));
      expect(r.status).toBe(1);
      expect(r.stderr).not.toContain(key);
    });
  }

  it("catches a Supabase service-role key assigned in an env file", () => {
    const r = scan(repo({ "app.env": `SUPABASE_SERVICE_ROLE_KEY=${FAKES.jwtEs256}\nOTHER=${FAKES.supabase}` }));
    expect(r.status).toBe(1);
  });

  it("does not flag ordinary words that merely contain a key prefix", () => {
    expect(scan(repo({ "doc.md": "<core_architecture_decision> and more_text_than_twenty_chars_here" })).status).toBe(0);
  });

  it("catches secrets in untracked files and in file names with spaces", () => {
    expect(scan(repo({ "my notes.txt": FAKES.stripe })).status).toBe(1);
  });

  it("still catches a secret when another tracked file was deleted", () => {
    const d = repo({ "gone.ts": "x", "leak.ts": FAKES.stripe });
    execFileSync("git", ["add", "-A"], { cwd: d });
    rmSync(join(d, "gone.ts"));
    expect(scan(d).status).toBe(1);
  });

  it("fails hard outside a git repository instead of reporting clean", () => {
    dir = mkdtempSync(join(tmpdir(), "nogit-"));
    const r = scan(dir);
    expect(r.status).not.toBe(0);
    expect(r.stdout).not.toContain("clean");
  });
});
