"use client";

import { useActionState } from "react";
import { useSay } from "@/components/lang";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Field, Input, Select, Textarea } from "@/components/ui";
import { SUPPORT_CATEGORIES } from "@/lib/support-rules";
import { fileSupportRequest, type SupportState } from "./actions";

/** "Report a problem": the account, business and page are attached for the person. */
export function SupportForm({ page, errorRef }: { page: string; errorRef: string }) {
  const say = useSay();
  const [state, action] = useActionState<SupportState | null, FormData>(fileSupportRequest, null);
  if (state?.ok) {
    return (
      <Alert tone="success">
        {say(`Thank you. We have your report. Its reference is ${state.ref}.`, `Salamat. Natanggap namin ang report mo. Ang reference nito ay ${state.ref}.`)}
      </Alert>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="page" value={page} />
      {state?.error ? <Alert>{state.error}</Alert> : null}
      <Field label={say("What is it about?", "Tungkol saan ito?")} htmlFor="category">
        <Select id="category" name="category" defaultValue={state?.values?.category ?? "bug"}>
          {SUPPORT_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {say(c.label, c.labelTl)}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label={say("What happened?", "Ano ang nangyari?")}
        htmlFor="message"
        hint={say("What you were doing, and what you saw. Don't include passwords.", "Ano ang ginagawa mo, at ano ang nakita mo. Huwag maglagay ng password.")}
      >
        <Textarea id="message" name="message" rows={5} maxLength={2000} required defaultValue={state?.values?.message} />
      </Field>
      <Field label={say("Error reference, if you saw one", "Error reference, kung may nakita ka")} htmlFor="errorRef" hint={say("Looks like MH-7A2F9C. Optional.", "Mukhang MH-7A2F9C. Optional.")}>
        <Input id="errorRef" name="errorRef" defaultValue={errorRef} placeholder="MH-" autoCapitalize="characters" maxLength={20} />
      </Field>
      <SubmitButton pendingText={say("Sending…", "Sine-send…")}>{say("Send report", "I-send ang report")}</SubmitButton>
    </form>
  );
}
