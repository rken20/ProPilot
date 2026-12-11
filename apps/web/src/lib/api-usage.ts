import "server-only";
import Anthropic, { type ClientOptions } from "@anthropic-ai/sdk";
import { DEMO } from "@/lib/demo";
import { apiProblem } from "@/lib/api-prices";
import { logAppError } from "@/lib/error-log";
import { createAdminClient } from "@/lib/supabase/admin";

/** What an AI call was for. These are the rows of Admin's Usage page. */
export type AiFeature = "reply" | "ask" | "qualifier" | "writing" | "reply_helper" | "follow_up" | "video_plan" | "price_check" | "post_import";

type Meter = { feature: AiFeature; businessId?: string | null };
const meters = new WeakMap<Anthropic, Meter>();

type Counts = { calls?: number; errors?: number; input?: number; output?: number; cacheRead?: number; cacheWrite?: number; searches?: number; problem?: "credit" | "key" | null };

/** Adds to the day's count. Never throws: counting a call must not break it. */
async function record(provider: "anthropic" | "resend", model: string, feature: string, businessId: string | null | undefined, n: Counts): Promise<void> {
  if (DEMO) return;
  try {
    const admin = createAdminClient();
    if (!admin) return;
    const { error } = await admin.rpc("record_api_use", {
      p_provider: provider,
      p_model: model,
      p_feature: feature,
      p_business: businessId ?? null,
      p_calls: n.calls ?? 1,
      p_errors: n.errors ?? 0,
      p_input: n.input ?? 0,
      p_output: n.output ?? 0,
      p_cache_read: n.cacheRead ?? 0,
      p_cache_write: n.cacheWrite ?? 0,
      p_searches: n.searches ?? 0,
      p_problem: n.problem ?? null,
    });
    if (error) console.error("[api-usage] not counted:", error.message);
  } catch (e) {
    console.error("[api-usage] not counted:", e instanceof Error ? e.message : e);
  }
}

/**
 * The AI client every feature uses. It behaves exactly like the plain client;
 * each call's tokens and web searches are added to the usage counter, and a
 * call the service refuses because the credit ran out or the key is wrong is
 * flagged for the owner in Admin.
 */
export function meteredAnthropic(options: ClientOptions, meter: Meter): Anthropic {
  const client = new Anthropic(options);
  meters.set(client, { ...meter });
  const create = client.messages.create.bind(client.messages) as (...args: unknown[]) => Promise<unknown>;
  const counted = async (...args: unknown[]) => {
    const m = meters.get(client) ?? meter;
    const model = String((args[0] as { model?: unknown } | undefined)?.model ?? "");
    try {
      const res = await create(...args);
      const u = (res as { usage?: Record<string, unknown> }).usage ?? {};
      const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
      await record("anthropic", model, m.feature, m.businessId, {
        input: num(u.input_tokens),
        output: num(u.output_tokens),
        cacheRead: num(u.cache_read_input_tokens),
        cacheWrite: num(u.cache_creation_input_tokens),
        searches: num((u.server_tool_use as { web_search_requests?: unknown } | undefined)?.web_search_requests),
      });
      return res;
    } catch (err) {
      const problem = apiProblem(err);
      await record("anthropic", model, m.feature, m.businessId, { errors: 1, problem });
      if (problem) {
        await logAppError({
          source: "ai",
          message: problem === "credit" ? "The AI service refused a call: the prepaid credit is used up." : "The AI service refused a call: the API key is wrong or switched off.",
          path: null,
          route: m.feature,
          businessId: m.businessId ?? null,
        });
      }
      throw err;
    }
  };
  (client.messages as unknown as { create: unknown }).create = counted;
  return client;
}

/** For a client shared across businesses (the lead qualifier's run): whose call comes next. */
export function meterBusiness(client: Anthropic, businessId: string | null): void {
  const m = meters.get(client);
  if (m) m.businessId = businessId;
}

/** One email handed to the email service. */
export const recordEmail = (sent: boolean) => record("resend", "", "email", null, { calls: 1, errors: sent ? 0 : 1 });
