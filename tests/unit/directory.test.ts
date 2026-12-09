import { describe, expect, it } from "vitest";
import { findCommunity } from "../../src/lib/directory";

describe("community directory matching", () => {
  it("uses the real catalogue and combines category with all search terms", () => {
    expect(findCommunity("")).toHaveLength(10);
    expect(findCommunity("", "honey").map((p) => p.id)).toEqual([
      "sidr",
      "honey",
    ]);
    expect(findCommunity("Hameem", "honey").map((p) => p.id)).toEqual(["sidr"]);
    expect(findCommunity("حميم sidr").map((p) => p.id)).toEqual(["sidr"]);
    expect(findCommunity("Hameem Qutuf")).toEqual([]);
    expect(findCommunity("", "missing")).toEqual([]);
  });
  it("handles case, spacing, apostrophes, Arabic vowel marks and tatweel", () => {
    expect(findCommunity("  DABBAS  ").map((p) => p.id)).toEqual(["dabbas"]);
    expect(findCommunity("Mezaira'a").map((p) => p.id)).toEqual([
      "dabbas",
      "khalas",
    ]);
    expect(findCommunity("Mezairaa").map((p) => p.id)).toEqual([
      "dabbas",
      "khalas",
    ]);
    expect(findCommunity("Al-Sadu").map((p) => p.id)).toEqual(["sadu"]);
    expect(findCommunity("الدَّبَّاس").map((p) => p.id)).toEqual(["dabbas"]);
    expect(findCommunity("حمـيم", "youth").map((p) => p.id)).toEqual(["stars"]);
    expect(findCommunity("   !!!   ")).toHaveLength(10);
  });
});
