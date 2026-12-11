"use client";

import { useEffect, useState } from "react";
import { reportError } from "@/app/error-actions";

/**
 * What a person sees when a page breaks: a plain sentence, a way to try again,
 * and a reference they can give to support. The reference comes from the error
 * log, where the same error is kept with the page and the account.
 */
export function ErrorScreen({ error, retry, inApp = false }: { error: unknown; retry: () => void; inApp?: boolean }) {
  const [ref, setRef] = useState<string | null>(null);
  const digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
  const message = error instanceof Error ? error.message : "";

  useEffect(() => {
    let live = true;
    reportError({ digest: digest || undefined, message, path: window.location.pathname })
      .then((r) => {
        if (live) setRef(r.ref);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [digest, message]);

  const button = "inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold";
  return (
    <div className="mx-auto flex min-h-[60svh] max-w-md flex-col items-center justify-center px-6 py-16 text-center">
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink/75">
        This page couldn&apos;t load. Nothing you saved before is lost. Try again, and if it keeps happening, tell us the reference below.
      </p>
      <p className="mt-4 rounded-xl bg-tile-sky px-4 py-2 text-sm font-semibold text-ink tabular-nums" aria-live="polite">
        Reference: {ref ?? (digest ? `#${digest}` : "…")}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => retry()} className={`${button} bg-grape-600 text-white hover:bg-grape-700`}>
          Try again
        </button>
        {/* Plain links: after a crash, a full page load is the safest way out. */}
        {inApp ? (
          <a href={`/app/support${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`} className={`${button} bg-white text-ink ring-1 ring-line hover:bg-grape-50`}>
            Report a problem
          </a>
        ) : (
          // eslint-disable-next-line @next/next/no-html-link-for-pages -- a full page load on purpose, to leave the broken state behind
          <a href="/" className={`${button} bg-white text-ink ring-1 ring-line hover:bg-grape-50`}>
            Go to the home page
          </a>
        )}
      </div>
    </div>
  );
}
