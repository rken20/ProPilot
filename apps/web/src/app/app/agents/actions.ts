"use server";

import { appSay } from "@/lib/lang-server";
import { revalidatePath } from "next/cache";
import { can } from "@propilot/shared";
import { runPipelineKeeper } from "@/lib/agent-runs";
import { runMatcher } from "@/lib/matcher-run";
import { runQualifier } from "@/lib/qualifier-run";
import { isStage } from "@/lib/pipeline";
import { requireBusiness, requireUser } from "@/lib/auth";
import { str } from "@/lib/form";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sendAsTeam, type TeamConversation } from "@/lib/team-send";

const UUID = /^[0-9a-f-]{36}$/i;

function refresh(prospectId?: string | null) {
  revalidatePath("/app/agents");
  revalidatePath("/app/pipeline");
  if (prospectId) revalidatePath(`/app/pipeline/${prospectId}`);
  revalidatePath("/app", "layout");
}

/**
 * The task, if the signed-in teammate can act on it. Reading through the user's
 * client means RLS decides visibility; writes then use the service role, scoped
 * to the same business and guarded on status so a task is only handled once.
 */
async function ownTask(id: string) {
  const biz = await requireBusiness();
  const user = await requireUser();
  if (!can(biz.role, "lead.update") || !UUID.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("agent_tasks")
    .select("id, business_id, kind, title, draft, prospect_id, conversation_id, status, proposed_stage")
    .eq("id", id)
    .eq("business_id", biz.businessId)
    .eq("status", "proposed")
    .maybeSingle();
  const admin = createAdminClient();
  return data && admin ? { biz, user, task: data, admin } : null;
}

async function logOnProspect(admin: NonNullable<ReturnType<typeof createAdminClient>>, businessId: string, prospectId: string | null, body: string, actor: string, touch: boolean) {
  if (!prospectId) return;
  await admin.from("prospect_events").insert({ business_id: businessId, prospect_id: prospectId, kind: "task", body: body.slice(0, 1000), actor });
  if (touch) await admin.from("prospects").update({ last_activity_at: new Date().toISOString() }).eq("id", prospectId).eq("business_id", businessId);
}

/** A reminder the teammate has taken care of. Counts as activity on the lead. */
export async function completeTask(id: string) {
  const found = await ownTask(id);
  if (!found) return;
  const { biz, user, task, admin } = found;
  const { data } = await admin
    .from("agent_tasks")
    .update({ status: "done", decided_by: user.id, decided_at: new Date().toISOString() })
    .eq("id", task.id)
    .eq("business_id", biz.businessId)
    .eq("status", "proposed")
    .select("id");
  if (data?.length) await logOnProspect(admin, biz.businessId, task.prospect_id, `Done: ${task.title}`, user.id, true);
  refresh(task.prospect_id);
}

/** Accept a suggested stage change. The move is made as the teammate, so the timeline shows who did it. */
export async function applyStageTask(id: string) {
  const found = await ownTask(id);
  if (!found || found.task.kind !== "stage" || !found.task.prospect_id || !isStage(found.task.proposed_stage ?? "")) return;
  const { biz, user, task, admin } = found;
  const { data: claimed } = await admin
    .from("agent_tasks")
    .update({ status: "done", decided_by: user.id, decided_at: new Date().toISOString() })
    .eq("id", task.id)
    .eq("business_id", biz.businessId)
    .eq("status", "proposed")
    .select("id");
  if (claimed?.length) {
    const supabase = await createClient();
    await supabase.from("prospects").update({ stage: task.proposed_stage }).eq("id", task.prospect_id).eq("business_id", biz.businessId);
  }
  refresh(task.prospect_id);
}

export async function dismissTask(id: string) {
  const found = await ownTask(id);
  if (!found) return;
  const { biz, user, task, admin } = found;
  await admin
    .from("agent_tasks")
    .update({ status: "dismissed", decided_by: user.id, decided_at: new Date().toISOString() })
    .eq("id", task.id)
    .eq("business_id", biz.businessId)
    .eq("status", "proposed");
  refresh(task.prospect_id);
}

/** Send an approved draft (as edited) in the lead's chat. */
export async function sendTask(id: string, form: FormData) {
  const say = await appSay();
  const found = await ownTask(id);
  if (!found || found.task.kind !== "message" || !found.task.conversation_id) return;
  const { biz, user, task, admin } = found;
  const text = str(form, "text").trim();
  if (!can(biz.role, "conversation.reply") || !text) return;
  const { data: claimed } = await admin
    .from("agent_tasks")
    .update({ status: "sending", decided_by: user.id, decided_at: new Date().toISOString() })
    .eq("id", task.id)
    .eq("business_id", biz.businessId)
    .eq("status", "proposed")
    .select("id");
  if (!claimed?.length) return refresh(task.prospect_id);

  const { data: conv } = await admin
    .from("messenger_conversations")
    .select("id, channel, page_row_id, psid, last_inbound_at")
    .eq("id", task.conversation_id)
    .eq("business_id", biz.businessId)
    .maybeSingle();
  const res = conv ? await sendAsTeam(admin, biz.businessId, conv as TeamConversation, text, user.id) : { error: say("This chat no longer exists.", "Wala na ang chat na ito.") };
  await admin
    .from("agent_tasks")
    .update(res.error ? { status: "failed", error: res.error.slice(0, 300) } : { status: "done", draft: text.slice(0, 2000) })
    .eq("id", task.id);
  if (!res.error) await logOnProspect(admin, biz.businessId, task.prospect_id, `Sent: ${text}`, user.id, false);
  refresh(task.prospect_id);
}

export type SettingsState = { error?: string; saved?: number };

export async function saveAgentSettings(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const say = await appSay();
  const biz = await requireBusiness();
  const user = await requireUser();
  if (!can(biz.role, "lead.assign")) return { error: "Only owners and admins can change this." };
  const days = Number(str(form, "followUpDays"));
  if (!Number.isInteger(days) || days < 1 || days > 30) return { error: say("Pick between 1 and 30 days.", "Pumili mula 1 hanggang 30 days.") };
  const chatLanguage = str(form, "chatLanguage") === "english" ? "english" : "taglish";
  const supabase = await createClient();
  const { error } = await supabase.from("agent_settings").upsert({
    business_id: biz.businessId,
    enabled: form.get("enabled") === "on",
    follow_up_days: days,
    chat_language: chatLanguage,
    offer_match_emails: form.get("offerMatchEmails") === "on",
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: say("Couldn't save. Please try again.", "Hindi na-save. Paki-try ulit.") };
  refresh();
  // The language also covers the business's public listing pages.
  revalidatePath("/l/[id]", "page");
  return { saved: Date.now() };
}

export type RunState = { error?: string; summary?: string };

/** Run the agents now instead of waiting for tomorrow morning. */
export async function runAgentsNow(): Promise<RunState> {
  const say = await appSay();
  const biz = await requireBusiness();
  if (!can(biz.role, "lead.assign")) return { error: "Only owners and admins can run the agents." };
  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("consume_rate_limit", { p_bucket: "agents_run_now", p_limit: 6, p_window_seconds: 3600 });
  if (allowed !== true) return { error: say("You've run the agents several times this hour. Try again later.", "Ilang beses mo nang ni-run ang agents ngayong oras. Subukan ulit mamaya.") };
  const admin = createAdminClient();
  if (!admin) return { error: say("The agents aren't available right now.", "Hindi available ang agents ngayon.") };
  const res = await runPipelineKeeper(admin, biz.businessId, "manual");
  const match = await runMatcher(admin, biz.businessId, "manual");
  const qual = await runQualifier(admin, biz.businessId, "manual", { limit: 10, deadline: Date.now() + 35_000 });
  refresh();
  if (!res.ok) return { error: res.summary };
  const total = res.proposed + match.proposed + qual.proposed;
  const parts = [res.summary, match.proposed ? match.summary : "", qual.checked ? qual.summary : ""].filter(Boolean).join(" ");
  return { summary: total ? `${parts} ${total} new suggestion${total === 1 ? "" : "s"} below.` : parts };
}
