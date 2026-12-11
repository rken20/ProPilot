"use client"; // Error boundaries must be Client Components

import { ErrorScreen } from "@/components/error-screen";

/** A broken screen inside the app keeps the menu around it, so the person can go elsewhere. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} inApp />;
}
