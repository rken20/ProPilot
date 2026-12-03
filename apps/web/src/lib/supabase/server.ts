import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import { DEMO } from "@/lib/demo";

type Cookies = Awaited<ReturnType<typeof cookies>>;

function real(cookieStore: Cookies) {
  return createServerClient(env.supabaseUrl(), env.supabaseAnonKey(), {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}

/**
 * Supabase client for Server Components, Route Handlers and Server Actions.
 * Runs as the signed-in user, so row-level security applies.
 */
export async function createClient(): Promise<ReturnType<typeof real>> {
  // The no-login demo: sample data, no database (src/demo/client.ts).
  if (DEMO) return (await import("@/demo/client")).demoClient() as unknown as ReturnType<typeof real>;
  return real(await cookies());
}
