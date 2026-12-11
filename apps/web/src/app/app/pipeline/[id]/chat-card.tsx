import Link from "next/link";
import { ArrowRight, CalendarDays, MessageCircle, Smartphone } from "lucide-react";
import { cx } from "@/components/ui";
import { prettyDate } from "@/lib/leads";
import { timeAgo } from "@/lib/time";

export type ChatRow = {
  id: string;
  channel: string;
  mode: string;
  last_message_at: string;
  display_name: string | null;
  lead_date: string | null;
  lead_notes: string | null;
  lead_status: string;
  needs_attention: boolean;
  attention_reason: string | null;
};
export type ChatMessage = { id: string; conversation_id: string; sender: string; body: string; created_at: string };

/** How many of the latest messages the lead's page shows. The whole chat is in the Inbox. */
export const CHAT_PREVIEW = 6;

const WHO: Record<string, string> = { buyer: "", ai: "AI", agent: "Team", page: "Page" };

/**
 * A lead's chat, on the lead's own page: who is answering, what they asked for,
 * and the latest messages, so nobody has to open the Inbox to see what was said.
 */
export function ChatCard({ chat, messages, total }: { chat: ChatRow; messages: ChatMessage[]; total: number }) {
  const app = chat.channel === "app";
  const Icon = app ? Smartphone : MessageCircle;
  const asked = chat.lead_status !== "none";
  return (
    <li className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <Icon className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="truncate">
            {app ? "MyHomeSeller chat" : "Messenger chat"}
            {!app && chat.display_name ? ` with ${chat.display_name}` : ""}
          </span>
        </p>
        <p className="flex items-center gap-2 text-xs text-muted">
          <span className={cx("rounded-full px-2 py-0.5 font-semibold", chat.mode === "ai" ? "bg-brand-50 text-brand-700" : "bg-brass-50 text-brass-700")}>
            {chat.mode === "ai" ? "AI answering" : "Team answering"}
          </span>
          {timeAgo(chat.last_message_at)}
        </p>
      </div>

      {chat.needs_attention ? (
        <p className="border-b border-line bg-orange-50 px-4 py-2 text-sm text-hot">{chat.attention_reason || "Waiting for a reply from your team."}</p>
      ) : null}

      {asked ? (
        <dl className="grid gap-x-6 gap-y-1 border-b border-line px-4 py-3 text-sm sm:grid-cols-2">
          <div className="flex items-center gap-1.5">
            <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
            <dt className="text-muted">Asked for a viewing:</dt>
            <dd className="font-medium">{chat.lead_date ? prettyDate(chat.lead_date) : "no date given"}</dd>
          </div>
          {chat.lead_notes ? (
            <div className="sm:col-span-2">
              <dt className="sr-only">Notes from the chat</dt>
              <dd className="text-muted">{chat.lead_notes}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {messages.length ? (
        <ol className="space-y-2 px-4 py-3" aria-label="Latest messages">
          {total > messages.length ? <li className="text-center text-xs text-muted">Earlier messages are in the Inbox</li> : null}
          {messages.map((m) => {
            const theirs = m.sender === "buyer";
            return (
              <li key={m.id} className={cx("flex", theirs ? "justify-start" : "justify-end")}>
                <div className="max-w-[85%]">
                  <p
                    className={cx(
                      "rounded-2xl px-3 py-2 text-sm break-words whitespace-pre-wrap",
                      theirs && "rounded-bl-md bg-zinc-100 text-ink",
                      m.sender === "ai" && "rounded-br-md bg-brand-50 text-brand-900",
                      (m.sender === "agent" || m.sender === "page") && "rounded-br-md bg-brand-600 text-white",
                    )}
                  >
                    {m.body.length > 400 ? `${m.body.slice(0, 400).trimEnd()}…` : m.body}
                  </p>
                  <p className={cx("mt-0.5 text-xs text-muted", !theirs && "text-right")}>
                    {WHO[m.sender] ? `${WHO[m.sender]} · ` : ""}
                    {timeAgo(m.created_at)}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="px-4 py-3 text-sm text-muted">No messages to show yet.</p>
      )}

      <Link href={`/app/inbox?c=${chat.id}`} className="flex items-center justify-center gap-1.5 border-t border-line px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-zinc-50">
        Open the chat to reply <ArrowRight className="size-4" aria-hidden />
      </Link>
    </li>
  );
}
