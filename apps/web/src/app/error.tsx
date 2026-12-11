"use client"; // Error boundaries must be Client Components

import { ErrorScreen } from "@/components/error-screen";

export default function AppWideError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} />;
}
