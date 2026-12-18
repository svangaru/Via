import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  GENERIC_PREVIEW,
  firstName,
  formatDateRange,
  invitePreview,
  previewPhoto,
  routeCities,
  routeLine,
  sharePreview,
} from "./share-card";

const PUBLIC = join(__dirname, "../../../apps/web/public");

describe("link previews", () => {
  it("takes only the first name, never an email", () => {
    expect(firstName("Sam Rivera")).toBe("Sam");
    expect(firstName("  Ana  ")).toBe("Ana");
    expect(firstName("")).toBeNull();
    expect(firstName(null)).toBeNull();
  });

  it("formats date ranges", () => {
    expect(formatDateRange("2027-05-03", "2027-05-12")).toBe("May 3 – 12, 2027");
    expect(formatDateRange("2027-05-30", "2027-06-04")).toBe("May 30 – Jun 4, 2027");
    expect(formatDateRange("2026-12-28", "2027-01-03")).toBe("Dec 28, 2026 – Jan 3, 2027");
    expect(formatDateRange("2027-05-03", "2027-05-03")).toBe("May 3, 2027");
  });

  it("lists route cities once, in day order", () => {
    const days = [
      { day_number: 3, city: "Florence" },
      { day_number: 1, city: "Rome" },
      { day_number: 2, city: "Rome" },
      { day_number: 4, city: "Venice" },
    ];
    expect(routeCities(days)).toEqual(["Rome", "Florence", "Venice"]);
    expect(routeLine(["A", "B", "C", "D", "E", "F", "G"])).toBe("A → B → C → D → E +2 more");
  });

  it("uses existing photos that are on disk", () => {
    for (const p of [previewPhoto("JP", "x"), previewPhoto(null, "x"), previewPhoto("HR", "x"), GENERIC_PREVIEW.image]) {
      expect(p).toMatch(/-1280\.jpg$/);
      expect(existsSync(join(PUBLIC, p)), p).toBe(true);
    }
    expect(previewPhoto("JP", "x")).toContain("/jp-");
  });

  it("invite: ordinary trip", () => {
    const p = invitePreview({
      tripId: "t2",
      countryCode: "IT",
      countryName: "Italy",
      startDate: "2027-05-03",
      endDate: "2027-05-12",
      group: null,
      organizerName: "Sam Rivera",
    });
    expect(p.title).toBe("Join our Italy trip on Via");
    expect(p.description).toBe("May 3 – 12, 2027 · Organized by Sam. Join our trip on Via.");
    expect(p.image).toContain("/it-");
    expect(JSON.stringify(p)).not.toContain("Rivera");
  });

  it("invite: group trip still gathering dates, no country yet", () => {
    const p = invitePreview({
      tripId: "t1",
      countryCode: null,
      countryName: null,
      startDate: "2027-06-01",
      endDate: "2027-06-07",
      group: { name: "Summer crew", datesPicked: false },
      organizerName: null,
    });
    expect(p.title).toBe("Summer crew");
    expect(p.description).toBe("Dates to be decided. Join our trip on Via.");
  });

  it("share: trip name, dates and route", () => {
    const p = sharePreview({
      tripId: "t3",
      tripName: "Spring in Japan",
      countryCode: "JP",
      countryName: "Japan",
      startDate: "2027-04-01",
      endDate: "2027-04-10",
      cities: ["Tokyo", "Kyoto", "Osaka"],
    });
    expect(p.title).toBe("Spring in Japan");
    expect(p.description).toBe("Apr 1 – 10, 2027 · Tokyo → Kyoto → Osaka");
  });
});
