import { describe, expect, it } from "vitest";
import { APP_NAME, pageTitle } from "@/lib/app-info";

describe("pageTitle", () => {
  it("memakai judul default tanpa subjudul", () => {
    expect(pageTitle()).toBe(`Pre-order ${APP_NAME}`);
  });

  it("menambahkan subjudul di depan nama aplikasi", () => {
    expect(pageTitle("Masuk")).toBe("Masuk · Ailene Coffee");
  });
});
