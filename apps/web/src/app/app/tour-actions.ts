"use server";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isTourKey } from "@/lib/tour";

/** The person finished or skipped these tours: don't show them again, on any device. */
export async function markToursSeen(keys: string[]): Promise<void> {
  const user = await requireUser();
  const add = [...new Set(keys)].filter(isTourKey);
  if (!add.length) return;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("tours_seen").eq("id", user.id).maybeSingle();
  const seen = new Set<string>((data?.tours_seen as string[] | null) ?? []);
  if (add.every((k) => seen.has(k))) return;
  for (const k of add) seen.add(k);
  // Row-level security limits this to the person's own profile.
  await supabase.from("profiles").update({ tours_seen: [...seen] }).eq("id", user.id);
}
