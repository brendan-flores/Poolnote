import { describe, expect, it } from "vitest";
import {
  ACCOUNT_GROUPS,
  filterAccountGroups,
  hasExactAccountMatch,
  type AccountCatalogEntry,
} from "@/lib/account-catalog";

function findItem(display: string): AccountCatalogEntry | undefined {
  for (const group of ACCOUNT_GROUPS) {
    const item = group.items.find((entry) => entry.display === display || entry.name === display);
    if (item) return item;
  }
  return undefined;
}

function filteredDisplays(query: string): string[] {
  return filterAccountGroups(query).flatMap((group) => group.items.map((item) => item.display));
}

describe("account catalog", () => {
  it("includes the major e-wallets and banks from the Stitch catalog", () => {
    expect(findItem("GCash")?.name).toBe("GCash");
    expect(findItem("Maya")?.name).toBe("Maya");
    expect(findItem("BPI")?.name).toBe("Bank of the Philippine Islands (BPI)");
    expect(findItem("BDO")?.name).toBe("BDO Unibank");
    expect(findItem("Metrobank")?.name).toBe("Metrobank");
    expect(findItem("LandBank")?.name).toBe("Land Bank of the Philippines (LandBank)");
    expect(findItem("Komo")?.name).toBe("EastWest Rural Bank (Komo)");
  });

  it("filters by acronym aliases", () => {
    expect(filteredDisplays("ub")).toContain("UnionBank");
    expect(filteredDisplays("lbp")).toContain("LandBank");
    expect(filteredDisplays("mbtc")).toContain("Metrobank");
    expect(filteredDisplays("komo")).toContain("Komo");
    expect(filteredDisplays("seabank")).toContain("MariBank");
  });

  it("treats exact name/display matches as catalog hits and aliases as custom fallbacks", () => {
    expect(hasExactAccountMatch("BPI")).toBe(true);
    expect(hasExactAccountMatch("gcash")).toBe(true);
    expect(hasExactAccountMatch("MariBank")).toBe(true);
    expect(hasExactAccountMatch("seabank")).toBe(false);
    expect(hasExactAccountMatch("ub")).toBe(false);
    expect(hasExactAccountMatch("   ")).toBe(false);
  });

  it("returns grouped catalog entries for empty queries", () => {
    expect(filterAccountGroups("")).toHaveLength(ACCOUNT_GROUPS.length);
    expect(filterAccountGroups("not-a-real-bank")).toEqual([]);
  });
});
