import { describe, expect, it } from "vitest";
import { priceCheckPayment, PRICE_CHECK_CREDITS } from "./credit-rules";
import { toFormValues as fromPost } from "./post-import";
import { readSize, sizeFacts, sizeValues } from "./property-size";

describe("a listing's size and rooms", () => {
  it("are all optional", () => {
    expect(readSize({})).toEqual({ ok: true, row: { floor_area_sqm: null, lot_area_sqm: null, bedrooms: null, bathrooms: null } });
  });

  it("read numbers the way people type them", () => {
    expect(readSize({ floorArea: "120.456", lotArea: "1,250 sqm", bedrooms: "3", bathrooms: " 2 " })).toEqual({
      ok: true,
      row: { floor_area_sqm: 120.46, lot_area_sqm: 1250, bedrooms: 3, bathrooms: 2 },
    });
    expect(readSize({ bedrooms: "0" })).toMatchObject({ ok: true, row: { bedrooms: 0 } });
  });

  it("point at each box that can't be read", () => {
    const r = readSize({ floorArea: "big", lotArea: "-5", bedrooms: "2.5", bathrooms: "99" });
    expect(r.ok).toBe(false);
    expect(Object.keys(r.ok ? {} : r.errors).sort()).toEqual(["bathrooms", "bedrooms", "floorArea", "lotArea"]);
    expect(readSize({ floorArea: "1e3" }).ok).toBe(false);
    expect(readSize({ floorArea: "2" }).ok).toBe(false);
  });

  it("go back into the form and onto the listing", () => {
    const row = { floor_area_sqm: "120.50", lot_area_sqm: 150, bedrooms: 3, bathrooms: null };
    expect(sizeValues(row)).toEqual({ floorArea: "120.5", lotArea: "150", bedrooms: "3", bathrooms: "" });
    expect(sizeFacts(row)).toEqual(["120.5 sqm floor area", "150 sqm lot", "3 bedrooms"]);
    expect(sizeFacts({ bedrooms: 0, bathrooms: 1 })).toEqual(["Studio", "1 bathroom"]);
    expect(sizeFacts({})).toEqual([]);
  });
});

describe("how the next price check is paid for", () => {
  it("is on the plan while checks are left, then on credits, then not at all", () => {
    expect(priceCheckPayment(null, 0)).toBe("plan");
    expect(priceCheckPayment(1, 0)).toBe("plan");
    expect(priceCheckPayment(0, PRICE_CHECK_CREDITS)).toBe("credits");
    expect(priceCheckPayment(0, PRICE_CHECK_CREDITS - 1)).toBe("none");
  });

  it("costs more in credits than a check costs to run", () => {
    // Up to about ₱4.98 a check; the cheapest credits are ₱1,199 for 10,000.
    expect((PRICE_CHECK_CREDITS * 1199) / 10_000).toBeGreaterThan(4.98);
  });
});

describe("size and rooms from a pasted post", () => {
  it("are filled only when the post states them, and only when they make sense", () => {
    expect(fromPost({ name: "House", floor_area_sqm: 120, lot_area_sqm: 150, bedrooms: 3, bathrooms: 2 })).toMatchObject({ floorArea: "120", lotArea: "150", bedrooms: "3", bathrooms: "2" });
    const odd = fromPost({ name: "House", floor_area_sqm: -1, bedrooms: 2.5, bathrooms: "two" });
    expect(odd).not.toHaveProperty("floorArea");
    expect(odd).not.toHaveProperty("bedrooms");
    expect(odd).not.toHaveProperty("bathrooms");
  });
});
