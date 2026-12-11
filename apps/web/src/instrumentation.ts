import type { Instrumentation } from "next";

/**
 * Every error the server catches while rendering a page, running a form action
 * or answering a route goes into the error log (Admin, Support), so a person
 * who saw "Something went wrong" can be helped from the reference on their
 * screen. The page's own error screen adds who it happened to.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  // The log is written with the server's database key, which the edge runtime (the proxy) doesn't load.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest?: unknown }).digest ?? "") : "";
  // Redirects and "not found" travel as errors inside Next.js. They aren't faults.
  if (digest.startsWith("NEXT_")) return;
  const { logAppError } = await import("@/lib/error-log");
  await logAppError({ source: "server", message: err, digest: digest || null, path: request.path, route: `${context.routeType}: ${context.routePath}` });
};
