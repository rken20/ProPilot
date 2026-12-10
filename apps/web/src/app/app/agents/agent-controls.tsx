"use client";

import { useActionState } from "react";
import { Play } from "lucide-react";
import { Alert } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { useSay } from "@/components/lang";
import { runAgentsNow, saveAgentSettings, type RunState, type SettingsState } from "./actions";

export function RunNow() {
  const [state, action] = useActionState<RunState, FormData>(runAgentsNow, {});
  return (
    <form action={action} className="space-y-3">
      <SubmitButton variant="secondary" pendingText="Checking your leads…">
        <Play className="size-4" aria-hidden /> Run now
      </SubmitButton>
      {state.error ? <Alert>{state.error}</Alert> : null}
      {state.summary ? <Alert tone="success">{state.summary}</Alert> : null}
    </form>
  );
}

export function AgentSettingsForm({
  enabled,
  followUpDays,
  chatLanguage,
  offerMatchEmails,
  emailReady,
}: {
  enabled: boolean;
  followUpDays: number;
  chatLanguage: "taglish" | "english";
  offerMatchEmails: boolean;
  /** Match emails need working email; until then the switch is saved but does nothing. */
  emailReady: boolean;
}) {
  const [state, action] = useActionState<SettingsState, FormData>(saveAgentSettings, {});
  const say = useSay();
  return (
    <form action={action} className="space-y-4">
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="enabled" defaultChecked={enabled} className="mt-0.5 size-4 accent-[var(--color-brand-600)]" />
        <span>
          <span className="font-medium">Run every morning</span>
          <span className="block text-muted">{say("Around 6 AM Philippine time. Turn off to pause all agents.", "Mga 6 AM, oras sa Pilipinas. I-off para i-pause ang lahat ng agents.")}</span>
        </span>
      </label>
      <div>
        <label htmlFor="followUpDays" className="text-sm font-medium">
          A lead is quiet after
        </label>
        <div className="mt-1.5 flex items-center gap-2">
          <input
            id="followUpDays"
            name="followUpDays"
            type="number"
            min={1}
            max={30}
            defaultValue={followUpDays}
            className="w-20 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-100"
          />
          <span className="text-sm text-muted">days with no messages or updates</span>
        </div>
      </div>
      <div>
        <label htmlFor="chatLanguage" className="text-sm font-medium">
          Language
        </label>
        <select
          id="chatLanguage"
          name="chatLanguage"
          defaultValue={chatLanguage}
          className="mt-1.5 block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-100"
        >
          <option value="taglish">Taglish (English at Tagalog)</option>
          <option value="english">English only</option>
        </select>
        <p className="mt-1 text-sm text-muted">
          {say(
            "How the AI writes to buyers, and the language of the app and your public listing pages. The same setting as Settings, Team.",
            "Ito ang gamit ng AI sa pag-chat sa buyers, pati ng app at ng public listing pages mo. Pareho ito ng nasa Settings, Team.",
          )}
        </p>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="offerMatchEmails" defaultChecked={offerMatchEmails} className="mt-0.5 size-4 accent-[var(--color-brand-600)]" />
        <span>
          <span className="font-medium">Offer match emails in chats</span>
          <span className="block text-muted">
            {say(
              "When a buyer says what they're looking for, the AI offers to email them properties that fit: yours first, then other sellers' on MyHomeSeller. They confirm from an email before anything is sent.",
              "Kapag sinabi ng buyer ang hanap niya, ia-alok ng AI na i-email siya ng mga property na bagay: sa'yo muna, tapos ng ibang sellers sa MyHomeSeller. Kino-confirm muna nila sa email bago may ma-send.",
            )}
            {emailReady ? null : (
              <span className="block">{say("Starts once MyHomeSeller's email is set up.", "Magsisimula kapag naka-set up na ang email ng MyHomeSeller.")}</span>
            )}
          </span>
        </span>
      </label>
      {state.error ? <Alert>{state.error}</Alert> : null}
      {state.saved ? <Alert tone="success">Saved.</Alert> : null}
      <SubmitButton variant="secondary" pendingText="Saving…">
        Save
      </SubmitButton>
    </form>
  );
}
