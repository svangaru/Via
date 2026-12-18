import { describe, expect, it } from "vitest";
import { GENERIC_CARD, firstName, formatDateRange, inviteCard, routeCities, routeLine, sharedTripCard } from "./share-card";

describe("share card copy", () => {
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
    expect(routeLine(["A", "B", "C", "D", "E", "F"])).toBe("A → B → C → D +2 more");
  });

  it("invite card: group trip still gathering dates", () => {
    const c = inviteCard({
      tripId: "t1",
      tripName: "Summer crew",
      countryCodes: [],
      countryNames: [],
      startDate: "2027-06-01",
      endDate: "2027-06-07",
      group: { datesPicked: false },
      organizerName: "Sam Rivera",
    });
    expect(c.dates).toBe("Dates to be decided");
    expect(c.detail).toBe("Sam is inviting you");
    expect(c.cta).toBe("Join our trip on Via");
    expect(c.countryCode).toBeNull();
    expect(JSON.stringify(c)).not.toContain("Rivera");
  });

  it("invite card: ordinary trip with dates and country", () => {
    const c = inviteCard({
      tripId: "t2",
      tripName: "Italy Adventure",
      countryCodes: ["IT"],
      countryNames: ["Italy"],
      startDate: "2027-05-03",
      endDate: "2027-05-12",
      group: null,
      organizerName: null,
    });
    expect(c.dates).toBe("May 3 – 12, 2027");
    expect(c.detail).toBe("A trip to Italy");
    expect(c.countryCode).toBe("IT");
    expect(c.metaDescription).toContain("You're invited to Italy Adventure");
  });

  it("share card shows the route", () => {
    const c = sharedTripCard({
      tripId: "t3",
      tripName: "",
      countryCode: "JP",
      countryName: "Japan",
      startDate: "2027-04-01",
      endDate: "2027-04-10",
      cities: ["Tokyo", "Kyoto", "Osaka"],
    });
    expect(c.title).toBe("A trip to Japan");
    expect(c.detail).toBe("Tokyo → Kyoto → Osaka");
    expect(c.metaDescription).toContain("Tokyo, Kyoto, Osaka");
  });

  it("generic card has no trip details", () => {
    expect(GENERIC_CARD.countryCode).toBeNull();
    expect(GENERIC_CARD.dates).toBeNull();
  });
});
