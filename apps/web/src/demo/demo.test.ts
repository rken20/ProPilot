import { describe, expect, it } from "vitest";
import { demoBusinessId, demoClient, demoMediaUrl, demoUserId } from "./client";

const DEMO_USER_ID = demoUserId();
const DEMO_BUSINESS_ID = demoBusinessId();
import { demoGraph } from "./facebook";
import { DEMO_SCRIPT } from "./layer";
import { staticPath } from "./paths";

describe("staticPath", () => {
  it("keeps plain pages as they are", () => {
    expect(staticPath("/app/inbox", "")).toBe("/app/inbox");
    expect(staticPath("/app/inbox/", "")).toBe("/app/inbox");
    expect(staticPath("/", "")).toBe("/");
  });
  it("saves a page with a query under a name of its own", () => {
    expect(staticPath("/app/inbox", "?c=d0000000-0000-4000-8000-000000000201")).toBe("/app/inbox/~c_d0000000-0000-4000-8000-000000000201");
    expect(staticPath("/admin/accounts", "q=Flores Homes&x=<1>")).toBe("/admin/accounts/~q_Flores_Homes_x__1_");
  });
});

describe("demoClient", () => {
  const db = demoClient();

  it("signs in as the sample owner", async () => {
    const { data } = await db.auth.getUser();
    expect(data.user?.id).toBe(DEMO_USER_ID);
  });

  it("filters, orders, limits and counts", async () => {
    const { data, count } = await db.from("properties").select("id, name, price_minor", { count: "exact" }).eq("business_id", DEMO_BUSINESS_ID).order("price_minor", { ascending: false }).limit(2);
    const rows = data as Array<{ price_minor: number }>;
    expect(rows).toHaveLength(2);
    expect(rows[0]!.price_minor).toBeGreaterThanOrEqual(rows[1]!.price_minor);
    expect(count).toBeGreaterThan(2);
  });

  it("joins a row to the one it points at, and to the ones pointing back", async () => {
    const { data } = await db.from("business_members").select("role, businesses(name)").eq("user_id", DEMO_USER_ID).eq("business_id", DEMO_BUSINESS_ID).single();
    expect((data as { businesses: { name: string } }).businesses.name).toBe("Sample Realty");
    const { data: listing } = await db.from("properties").select("id, property_media(storage_path)").eq("business_id", DEMO_BUSINESS_ID).eq("is_public", true).limit(1).single();
    expect(Array.isArray((listing as { property_media: unknown[] }).property_media)).toBe(true);
  });

  it("answers single() with an error when nothing matches, as Supabase does", async () => {
    const { data, error } = await db.from("properties").select("id").eq("id", "nope").single();
    expect(data).toBeNull();
    expect(error?.code).toBe("PGRST116");
  });

  it("accepts writes and changes nothing", async () => {
    const before = await db.from("properties").select("id", { count: "exact", head: true });
    await db.from("properties").delete().eq("business_id", DEMO_BUSINESS_ID);
    await db.from("properties").insert({ name: "New" });
    const after = await db.from("properties").select("id", { count: "exact", head: true });
    expect(after.count).toBe(before.count);
  });

  it("refuses sign-in and uploads", async () => {
    expect((await db.auth.signInWithPassword()).error).not.toBeNull();
    expect((await db.storage.from().upload()).error).not.toBeNull();
  });
});

describe("demo photos and Facebook", () => {
  it("maps a sample photo path to a stock image", () => {
    expect(demoMediaUrl("biz/prop/2-condo-living-1040.webp")).toBe("/images/condo-living-1040.webp");
    expect(demoMediaUrl("biz/prop/abc.jpg")).toBeNull();
  });
  it("answers Facebook reads with sample numbers and writes with nothing", () => {
    const post = demoGraph("https://graph.facebook.com/v25.0/100000000000001_900301?fields=reactions") as { reactions: { summary: { total_count: number } } };
    expect(post.reactions.summary.total_count).toBeGreaterThan(0);
    expect(demoGraph("https://graph.facebook.com/v25.0/act_1/campaigns", { method: "POST" })).toEqual({ id: "0", success: true });
  });
});

describe("the demo page script", () => {
  it("is valid JavaScript", () => {
    expect(() => new Function(DEMO_SCRIPT)).not.toThrow();
  });
});
