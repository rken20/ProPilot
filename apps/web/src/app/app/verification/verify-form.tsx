"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SELLER_CAPACITIES, type SellerCapacity } from "@propilot/shared";
import { useSay } from "@/components/lang";
import { Alert, Input, Label, buttonClass, cx } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { CAPACITY_LABEL } from "@/lib/seller-trust";
import { DOC_LABEL, MAX_BYTES, REQUIRED, REVIEW_DAYS, isDocMime, type DocKind, type PlannedFile } from "@/lib/verification-rules";
import type { sendVerification, startVerification } from "./actions";

type Step = { kind: "idle" } | { kind: "busy"; text: string } | { kind: "error"; message: string };

/** Pick how you sell, add each document, agree, send. The files go straight to private storage, never through this page's server. */
export function VerifyForm({ start, send }: { start: typeof startVerification; send: typeof sendVerification }) {
  const say = useSay();
  const router = useRouter();
  const [capacity, setCapacity] = useState<SellerCapacity | null>(null);
  const [files, setFiles] = useState<Partial<Record<DocKind, File>>>({});
  const [broker, setBroker] = useState("");
  const [consent, setConsent] = useState(false);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const offline = say("Couldn't reach the server. Check your connection and try again.", "Hindi maabot ang server. I-check ang connection mo at subukan ulit.");

  const need = capacity ? REQUIRED[capacity] : [];
  const missing = need.filter((k) => !files[k]);
  const ready = capacity && !missing.length && consent && (capacity !== "agent" || broker.trim().length >= 2);
  const busy = step.kind === "busy";

  function pick(kind: DocKind, file: File | undefined) {
    if (file && (!isDocMime(file.type) || file.size > MAX_BYTES)) {
      setStep({
        kind: "error",
        message: say(
          "Use a photo (JPG, PNG or WebP) or a PDF of 10 MB or less.",
          "Gumamit ng photo (JPG, PNG o WebP) o PDF na 10 MB pababa.",
        ),
      });
      return;
    }
    setStep({ kind: "idle" });
    setFiles((f) => ({ ...f, [kind]: file }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    const chosen = need.map((k) => ({ kind: k, file: files[k]! }));
    const plan: PlannedFile[] = chosen.map((c) => ({ kind: c.kind, mime: c.file.type as PlannedFile["mime"], size: c.file.size }));
    setStep({ kind: "busy", text: say("Getting ready…", "Inihahanda…") });
    const res = await start({ capacity: capacity!, broker, files: plan }).catch(() => ({ error: offline }) as Awaited<ReturnType<typeof start>>);
    if (res.error || !res.requestId || !res.uploads || !res.bucket) return setStep({ kind: "error", message: res.error ?? offline });

    const storage = createClient().storage.from(res.bucket);
    for (const [i, up] of res.uploads.entries()) {
      const file = chosen.find((c) => c.kind === up.kind)!.file;
      setStep({ kind: "busy", text: say(`Uploading ${i + 1} of ${res.uploads.length}…`, `Ina-upload ang ${i + 1} sa ${res.uploads.length}…`) });
      const sent = await storage.uploadToSignedUrl(up.path, up.token, file, { contentType: up.mime, upsert: true }).catch(() => ({ error: true }));
      if (sent.error)
        return setStep({
          kind: "error",
          message: say("A file couldn't be uploaded. Check your connection and send again.", "Hindi na-upload ang isang file. I-check ang connection mo at i-send ulit."),
        });
    }

    setStep({ kind: "busy", text: say("Checking your files…", "Chine-check ang files mo…") });
    const done = await send(res.requestId, consent).catch(() => ({ ok: undefined, error: offline }));
    if (!done.ok) return setStep({ kind: "error", message: done.error ?? offline });
    setStep({ kind: "idle" });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <fieldset>
        <legend className="text-sm font-semibold text-ink">{say("How do you sell?", "Paano ka nagbebenta?")}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {SELLER_CAPACITIES.map((c) => (
            <label
              key={c}
              className={cx(
                "flex cursor-pointer items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm transition-colors",
                capacity === c ? "border-[#1565e6] bg-tile-sky text-ink" : "border-line bg-white text-ink hover:bg-grape-50",
              )}
            >
              <input
                type="radio"
                name="capacity"
                value={c}
                checked={capacity === c}
                onChange={() => {
                  setCapacity(c);
                  setFiles({});
                }}
                disabled={busy}
                className="accent-[#1565e6]"
              />
              {CAPACITY_LABEL[c]}
            </label>
          ))}
        </div>
      </fieldset>

      {capacity ? (
        <div className="space-y-4">
          <p className="text-sm font-semibold text-ink">{say("Add each document", "Idagdag ang bawat document")}</p>
          {need.map((k) => {
            const id = `doc-${k}`;
            return (
              <div key={k} className="rounded-2xl bg-grape-50/60 p-4">
                <Label htmlFor={id}>{say(...DOC_LABEL[k].name)}</Label>
                <p id={`${id}-hint`} className="mt-0.5 text-xs text-muted">
                  {say(...DOC_LABEL[k].hint)}
                </p>
                <input
                  id={id}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  aria-describedby={`${id}-hint`}
                  disabled={busy}
                  onChange={(e) => pick(k, e.target.files?.[0])}
                  className="mt-2 block w-full text-sm text-ink file:mr-3 file:rounded-full file:border-0 file:bg-white file:px-4 file:py-2 file:text-sm file:font-semibold file:text-grape-700 file:ring-1 file:ring-grape-100 hover:file:bg-grape-50"
                />
              </div>
            );
          })}
          {capacity === "agent" ? (
            <div>
              <Label htmlFor="broker">{say("The broker you work under", "Ang broker na pinagtatrabahuhan mo")}</Label>
              <Input id="broker" value={broker} onChange={(e) => setBroker(e.target.value)} maxLength={120} disabled={busy} placeholder="Maria Cruz Realty" />
            </div>
          ) : null}
          <p className="text-xs text-muted">
            {say(
              "Photos (JPG, PNG, WebP) or PDFs, up to 10 MB each. Make sure every word and your photo are clear.",
              "Photos (JPG, PNG, WebP) o PDF, hanggang 10 MB bawat isa. Siguraduhing malinaw ang bawat salita at ang picture mo.",
            )}
          </p>
        </div>
      ) : null}

      {capacity ? (
        <label className="flex items-start gap-3 rounded-2xl border border-line p-4 text-sm text-ink">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={busy} className="mt-0.5 accent-[#1565e6]" />
          <span>
            {say(
              `I agree that MyHomeSeller may look at these documents only to verify me as a seller. Only MyHomeSeller's admin can open them, they're never shown to buyers, and they're deleted as soon as the review is done, or after ${REVIEW_DAYS} days.`,
              `Pumapayag ako na tingnan ng MyHomeSeller ang mga documents na ito para lang i-verify ako bilang seller. Admin lang ng MyHomeSeller ang makakabukas nito, hindi ito ipapakita sa buyers, at buburahin pagkatapos ng review, o pagkalipas ng ${REVIEW_DAYS} araw.`,
            )}
          </span>
        </label>
      ) : null}

      {step.kind === "error" ? <Alert>{step.message}</Alert> : null}

      {capacity ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!ready || busy} className={buttonClass("primary")}>
            {busy ? step.text : say("Send for Review", "I-send para sa Review")}
          </button>
          {!busy && missing.length ? (
            <span className="text-xs text-muted">
              {say(`${missing.length} more to add`, `${missing.length} pa ang idadagdag`)}
            </span>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
