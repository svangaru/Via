import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GLOBE_COUNTRIES } from "./constants";
import { countryImage, imageIndexFor } from "./country-images";

const PUBLIC = join(__dirname, "../../../apps/web/public");

describe("country images", () => {
  it("has all three photos at both sizes for every live country", () => {
    const live = GLOBE_COUNTRIES.filter((c) => c.active).map((c) => c.code);
    expect(live.length).toBe(10);
    for (const code of live) {
      for (const n of [0, 1, 2]) {
        const img = countryImage(code, n);
        expect(img, code).not.toBeNull();
        for (const part of img!.srcSet.split(", ")) expect(existsSync(join(PUBLIC, part.split(" ")[0])), part).toBe(true);
      }
    }
  });

  it("wraps the index and has nothing for countries without photos", () => {
    expect(countryImage("it", 3)?.src).toBe(countryImage("IT", 0)?.src);
    expect(countryImage("IT", -1)?.src).toBe(countryImage("IT", 2)?.src);
    expect(new Set([0, 1, 2].map((n) => countryImage("IT", n)?.src)).size).toBe(3);
    expect(countryImage("HR", 0)).toBeNull();
  });

  it("gives a trip the same photo every time", () => {
    const id = "3f6a2b1c-0000-4000-8000-000000000000";
    expect(imageIndexFor(id)).toBe(imageIndexFor(id));
    expect([0, 1, 2]).toContain(imageIndexFor(id));
  });
});
