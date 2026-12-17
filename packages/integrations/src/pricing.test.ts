import { describe, expect, it } from "vitest";
import { addUsage, claudeCostMicros, formatMicros, NO_USAGE } from "./pricing";

describe("claudeCostMicros", () => {
  it("prices Sonnet 5.5 input, output and cache tokens", () => {
    // 10K in × $2 + 5K out × $10 + 20K cache read × $0.10 + 4K cache write × $2.50 (per MTok)
    const micros = claudeCostMicros("claude-sonnet-5-5", {
      inputTokens: 10_000,
      outputTokens: 5_000,
      cacheReadTokens: 20_000,
      cacheWriteTokens: 4_000,
    });
    expect(micros).toBe(20_000 + 50_000 + 2_000 + 10_000);
  });

  it("uses Haiku 5.5's higher rate past 100K prompt tokens", () => {
    const short = claudeCostMicros("claude-haiku-5-5", { ...NO_USAGE, inputTokens: 100_000 });
    const long = claudeCostMicros("claude-haiku-5-5", { ...NO_USAGE, inputTokens: 100_001 });
    expect(short).toBe(10_000);
    expect(long).toBe(50_001); // 100_001 × $0.50, rounded
  });

  it("prices an unknown model as Sonnet rather than free", () => {
    const usage = { ...NO_USAGE, inputTokens: 1_000_000 };
    expect(claudeCostMicros("claude-mystery", usage)).toBe(claudeCostMicros("claude-sonnet-5-5", usage));
  });
});

describe("helpers", () => {
  it("adds usage and formats micro-dollars", () => {
    const u = addUsage({ inputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 }, { inputTokens: 1, outputTokens: 1, cacheReadTokens: 1, cacheWriteTokens: 1 });
    expect(u).toEqual({ inputTokens: 2, outputTokens: 3, cacheReadTokens: 4, cacheWriteTokens: 5 });
    expect(formatMicros(1_234_567)).toBe("$1.23");
    expect(formatMicros(1_234)).toBe("$0.0012");
    expect(formatMicros(0)).toBe("$0.00");
  });
});
