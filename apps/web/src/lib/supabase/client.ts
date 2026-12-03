"use client";

import { createBrowserClient } from "@supabase/ssr";
import { DEMO } from "@/lib/demo";
import { demoBrowserClient } from "@/demo/browser";

/** Supabase client for Client Components. Uses only the public anon key. */
export function createClient() {
  if (DEMO) return demoBrowserClient() as unknown as ReturnType<typeof createBrowserClient>;
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
