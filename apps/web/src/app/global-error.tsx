"use client"; // Error boundaries must be Client Components

import { useEffect, useState } from "react";
import { reportError } from "./error-actions";

/**
 * The last resort, when the root layout itself breaks. It renders its own
 * document, without the app's styles, so it is styled inline.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const [ref, setRef] = useState<string | null>(null);
  const digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
  useEffect(() => {
    reportError({ digest: digest || undefined, message: error instanceof Error ? error.message : "", path: window.location.pathname })
      .then((r) => setRef(r.ref))
      .catch(() => {});
  }, [digest, error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f4f7fd", color: "#0b1f44" }}>
        <title>Something went wrong · MyHomeSeller</title>
        <main style={{ maxWidth: 420, margin: "0 auto", padding: "96px 24px", textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: 0 }}>Something went wrong</h1>
          <p style={{ fontSize: 14, lineHeight: 1.5, color: "#3b4a66" }}>MyHomeSeller couldn&apos;t load. Nothing you saved before is lost. Please try again.</p>
          <p style={{ fontSize: 14, fontWeight: 600 }}>Reference: {ref ?? (digest ? `#${digest}` : "…")}</p>
          <button type="button" onClick={() => retry()} style={{ minHeight: 44, padding: "10px 20px", border: 0, borderRadius: 12, background: "#1f6fe5", color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
