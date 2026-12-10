import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";

/**
 * The dashboard's own building blocks: the key-number tile, the card with a
 * navy title bar, a row in a list, and the colored shortcut tile. The seller's
 * dashboard and the admin dashboard are both made of these, so they read as one.
 * Server-safe (no hooks).
 */

/** A key number: round colored icon, the figure, and how it changed. */
export function Stat({
  icon: Icon,
  circle,
  tile,
  label,
  value,
  trend,
  note,
  href,
  chevron = false,
}: {
  icon: LucideIcon;
  circle: string;
  tile: string;
  label: string;
  value: ReactNode;
  trend?: number | null;
  note: ReactNode;
  href?: string;
  /** Show the arrow on the right, as on the first and last cards. */
  chevron?: boolean;
}) {
  const className = cx("flex flex-col gap-2.5 rounded-[var(--radius-tile)] p-3.5 sm:flex-row sm:items-center sm:gap-3.5 sm:p-4", tile, href && "pp-lift");
  const body = (
    <>
      <span className={cx("grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-br text-white shadow-[0_8px_18px_-8px_rgb(0_0_0/0.45)] sm:size-12", circle)}>
        <Icon className="size-6" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-ink/80">{label}</span>
        <span className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-[1.75rem] leading-none font-extrabold tracking-tight sm:text-[2rem]">{value}</span>
          {trend === null || trend === undefined ? null : (
            <span className={cx("inline-flex items-center text-sm font-bold tabular-nums", trend > 0 ? "text-good" : trend < 0 ? "text-hot" : "text-muted")}>
              {trend > 0 ? <ArrowUp className="size-3.5" aria-hidden /> : trend < 0 ? <ArrowDown className="size-3.5" aria-hidden /> : null}
              {trend > 0 ? "+" : ""}
              {trend}%
            </span>
          )}
        </span>
        <span className="mt-1 block text-xs text-muted">{note}</span>
      </span>
      {href && chevron ? <ChevronRight className="size-5 shrink-0 text-ink/60 max-sm:hidden" aria-hidden /> : null}
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** A card with a dark title bar, like the mockup's activity and quick-action panels. */
export function Panel({
  icon,
  title,
  action,
  className,
  children,
}: {
  icon: ReactNode;
  title: string;
  action?: { href: string; label: string };
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cx("flex flex-col overflow-hidden rounded-[1.5rem] border border-line bg-white shadow-[var(--shadow-card)]", className)}>
      <div className="flex items-center justify-between gap-3 bg-frame-1 px-5 py-3 text-white">
        <h2 className="flex items-center gap-2.5 text-base font-extrabold tracking-tight">
          {icon}
          {title}
        </h2>
        {action ? (
          <Link href={action.href} className="inline-flex items-center gap-1 text-sm font-semibold text-white/85 hover:text-white">
            {action.label} <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function Row({ href, icon, title, detail, when }: { href?: string; icon: ReactNode; title: string; detail: string; when: string }) {
  const body = (
    <span className="flex items-start gap-3 py-2.5">
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold">{title}</span>
        <span className="block truncate text-[13px] text-muted">{detail}</span>
      </span>
      <span className="shrink-0 pt-0.5 text-xs text-muted">{when}</span>
    </span>
  );
  return href ? (
    <Link href={href} className="-mx-2 block rounded-xl px-2 hover:bg-grape-50">
      {body}
    </Link>
  ) : (
    body
  );
}

/** A colored shortcut tile. Without `href` it's something that isn't ready yet, so it can't be pressed. */
export function Action({
  href,
  icon: Icon,
  tone,
  label,
  note,
  className: extra,
  tour,
}: {
  href?: string;
  icon: LucideIcon;
  tone: string;
  label: string;
  note?: string;
  className?: string;
  /** What the in-app tour points at (data-tour). */
  tour?: string;
}) {
  const className = cx(
    "flex min-h-16 flex-col justify-center gap-2 rounded-2xl bg-gradient-to-br p-3.5 text-sm leading-tight font-bold text-white sm:flex-row sm:items-center sm:justify-start sm:gap-3",
    tone,
    href ? "pp-lift pp-bounce" : "cursor-default",
    extra,
  );
  const body = (
    <>
      <Icon className="size-6 shrink-0" aria-hidden />
      <span className="min-w-0">
        {label}
        {note ? <span className="mt-0.5 block text-xs font-semibold text-white/85">{note}</span> : null}
      </span>
    </>
  );
  return href ? (
    <Link href={href} className={className} data-tour={tour}>
      {body}
    </Link>
  ) : (
    <div className={className} aria-disabled="true" data-tour={tour}>
      {body}
    </div>
  );
}
