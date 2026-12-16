import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// Penjaga: secret key hanya boleh dipakai di tests/, tidak pernah di kode aplikasi.
const FORBIDDEN = /SUPABASE_SECRET_KEY|SERVICE_ROLE|service_role|sb_secret_/;

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

describe("kode aplikasi tidak memakai secret key", () => {
  it("tidak ada referensi secret key di src/ dan file config", () => {
    const files = [...listFiles("src"), "next.config.ts"];
    const offenders = files.filter((file) => FORBIDDEN.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});
