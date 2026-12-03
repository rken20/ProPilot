/**
 * The demo's stand-in for Facebook. In the no-login demo every Graph API call
 * in lib/meta.ts is answered here with made-up numbers for the sample Page, so
 * the Marketing Agent's screens fill in and nothing leaves the server.
 */

/** Made-up results per sample post, keyed by the end of its Facebook post id. */
const POSTS: Record<string, { reactions: number; comments: number; shares: number; views: number; adViews: number; clicks: number; plays?: number; paidPlays?: number; avgWatchMs?: number; lengthMs?: number; ends?: number; paidEnds?: number }> = {
  "900301": { reactions: 86, comments: 14, shares: 9, views: 21300, adViews: 18450, clicks: 412, plays: 9800, paidPlays: 8600, avgWatchMs: 6400, lengthMs: 15000, ends: 310, paidEnds: 1150 },
  "900302": { reactions: 41, comments: 6, shares: 3, views: 9050, adViews: 7210, clicks: 188, plays: 4100, paidPlays: 3350, avgWatchMs: 5200, lengthMs: 15000, ends: 120, paidEnds: 430 },
  "900303": { reactions: 23, comments: 4, shares: 2, views: 1240, adViews: 0, clicks: 57 },
  "900304": { reactions: 17, comments: 2, shares: 1, views: 860, adViews: 0, clicks: 31 },
};

export function demoGraph(url: string, init?: RequestInit): unknown {
  const u = new URL(url);
  const path = u.pathname.replace(/^\/v\d+\.\d+\//, "");
  // Posting, boosting, stopping: accepted and forgotten.
  if (init?.method && init.method !== "GET") return { id: "0", success: true };

  const insights = /^(\d+_(\d+))\/insights$/.exec(path);
  if (insights) {
    const p = POSTS[insights[2]!];
    if (!p) return { data: [] };
    const totals: Record<string, number | undefined> = {
      post_media_view: p.views,
      post_clicks: p.clicks,
      post_video_views: p.plays,
      post_video_views_paid: p.paidPlays,
      post_video_avg_time_watched: p.avgWatchMs,
      post_video_length: p.lengthMs,
      post_video_complete_views_organic: p.ends,
      post_video_complete_views_paid: p.paidEnds,
    };
    const split = u.searchParams.get("breakdown") === "is_from_ads";
    return {
      data: (u.searchParams.get("metric") ?? "")
        .split(",")
        .filter((m) => totals[m] !== undefined)
        .map((name) => ({ name, period: "lifetime", values: [{ value: split ? { true: p.adViews, false: p.views - p.adViews } : totals[name] }] })),
    };
  }
  const post = /^\d+_(\d+)$/.exec(path);
  if (post) {
    const p = POSTS[post[1]!];
    return p ? { reactions: { summary: { total_count: p.reactions } }, comments: { summary: { total_count: p.comments } }, shares: { count: p.shares } } : {};
  }
  if (path === "search") return { data: [{ key: "1803462", name: u.searchParams.get("q") ?? "Iloilo City", country_code: "PH" }] };
  if (/^act_\d+\/delivery_estimate$/.test(path)) return { data: [{ estimate_mau_lower_bound: 182000, estimate_mau_upper_bound: 214000, estimate_ready: true }] };
  if (path === "me/adaccounts") return { data: [{ account_id: "100000000001", name: "Sample Realty Ads", currency: "PHP", account_status: 1 }] };
  // Lists (a Page's recent posts, a campaign's results): nothing new, so the sample rows stand.
  return { data: [] };
}

/** What lib/meta.ts reads from the environment on the real site. */
export const DEMO_META = { appId: "100000000000000", appSecret: "demo", version: "v25.0", scopes: [] as string[] };
