import { describe, expect, it } from "vitest";
import {
  forecastFor,
  inForecastWindow,
  typicalFor,
  typicalRange,
  weatherNote,
} from "./weather";

describe("inForecastWindow", () => {
  it("covers today and the next 15 days", () => {
    expect(inForecastWindow("2026-12-17", "2026-12-17")).toBe(true);
    expect(inForecastWindow("2027-01-01", "2026-12-17")).toBe(true);
    expect(inForecastWindow("2027-01-02", "2026-12-17")).toBe(false);
    expect(inForecastWindow("2026-12-16", "2026-12-17")).toBe(false);
  });
});

describe("typicalRange", () => {
  it("spans the same dates over past years and stops before the archive lag", () => {
    expect(typicalRange(["2027-06-10", "2027-06-02"], "2026-12-17")).toEqual({
      start: "2024-05-30",
      end: "2026-06-13",
    });
    expect(typicalRange(["2026-12-20"], "2026-12-17")?.end).toBe("2025-12-23");
    expect(typicalRange([], "2026-12-17")).toBeNull();
  });
});

describe("typicalFor", () => {
  it("averages nearby dates across years, wrapping the new year", () => {
    const history = {
      time: ["2024-12-30", "2025-01-02", "2025-06-01", "2025-12-31"],
      temperature_2m_max: [10, 14, 30, 12],
      temperature_2m_min: [2, 4, 20, 3],
      precipitation_sum: [0, 5, 0, 0.2],
    };
    const w = typicalFor(["2027-01-01"], history).get("2027-01-01");
    expect(w).toMatchObject({ kind: "typical", highC: 12, lowC: 3 });
    expect(w?.rain).toBeCloseTo(1 / 3);
  });
});

describe("weatherNote", () => {
  it("writes forecasts and typical weather in °C and °F, without semicolons", () => {
    const [wet] = forecastFor({
      time: ["2026-12-20"],
      temperature_2m_max: [14],
      temperature_2m_min: [6],
      precipitation_probability_max: [70],
      weather_code: [61],
    }).values();
    const note = weatherNote(wet);
    expect(note).toBe(
      "Forecast: Light rain, 14°/6°C (57°/43°F), 70% chance of rain. Keep an indoor plan handy",
    );
    const typical = weatherNote({ date: "2027-07-01", kind: "typical", highC: 31, lowC: 22, rain: 0.05, code: null });
    expect(typical).toBe("Usually 31°/22°C (88°/72°F) this time of year, rain is rare");
    expect(note + typical).not.toContain(";");
  });
});
