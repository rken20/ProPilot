"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LifeBuoy } from "lucide-react";

/** "Help and support" in the side menu. It carries the page the person is on, so a report says where the problem was. */
export function SupportLink({ className }: { className?: string }) {
  const path = usePathname();
  const from = path && path !== "/app/support" ? `?from=${encodeURIComponent(path)}` : "";
  return (
    <Link href={`/app/support${from}`} className={className}>
      <LifeBuoy className="size-4" aria-hidden /> Help and support
    </Link>
  );
}
