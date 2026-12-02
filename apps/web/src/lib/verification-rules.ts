import type { SellerCapacity } from "@propilot/shared";

/**
 * Seller verification by upload: what each kind of seller sends, and the checks
 * on each file. The documents are read by the app admin only and deleted once
 * the admin decides (or after REVIEW_DAYS), so nothing here is ever shown publicly.
 */

export const DOC_KINDS = ["gov_id", "ownership", "prc_id", "license_to_sell", "registration"] as const;
export type DocKind = (typeof DOC_KINDS)[number];

/** What each kind of seller uploads, in the order the form asks. */
export const REQUIRED: Record<SellerCapacity, readonly DocKind[]> = {
  owner: ["gov_id", "ownership"],
  broker: ["prc_id"],
  agent: ["prc_id"],
  developer: ["license_to_sell", "registration"],
};

/** Each document as the seller reads it: a name, then what counts. [English, Taglish]. */
export const DOC_LABEL: Record<DocKind, { name: [string, string]; hint: [string, string] }> = {
  gov_id: {
    name: ["Government ID", "Government ID"],
    hint: [
      "Passport, driver's licence, UMID, PhilSys ID or another government ID with your photo and name.",
      "Passport, driver's licence, UMID, PhilSys ID o ibang government ID na may picture at pangalan mo.",
    ],
  },
  ownership: {
    name: ["Proof of ownership", "Patunay na sa iyo ang property"],
    hint: [
      "The title (TCT or CCT) or the tax declaration, showing your name as the owner.",
      "Ang titulo (TCT o CCT) o ang tax declaration, na nakapangalan sa iyo bilang may-ari.",
    ],
  },
  prc_id: {
    name: ["PRC ID", "PRC ID"],
    hint: [
      "Your PRC ID as a real estate broker or salesperson, front side, still valid.",
      "Ang PRC ID mo bilang real estate broker o salesperson, harap, valid pa.",
    ],
  },
  license_to_sell: {
    name: ["DHSUD License to Sell", "DHSUD License to Sell"],
    hint: ["The License to Sell for the project you're listing.", "Ang License to Sell ng project na nililista mo."],
  },
  registration: {
    name: ["SEC or DTI registration", "SEC o DTI registration"],
    hint: ["Your company's SEC certificate or DTI business name registration.", "SEC certificate ng company mo o DTI business name registration."],
  },
};

export const MAX_BYTES = 10 * 1024 * 1024;
/** After this many days with no decision, the files are deleted and the seller can send again. */
export const REVIEW_DAYS = 30;
export const DOC_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;
export type DocMime = keyof typeof DOC_TYPES;
export const isDocMime = (v: unknown): v is DocMime => typeof v === "string" && v in DOC_TYPES;
export const isDocKind = (v: unknown): v is DocKind => typeof v === "string" && (DOC_KINDS as readonly string[]).includes(v);

/** A file the seller picked, as the browser describes it, before any upload. */
export type PlannedFile = { kind: DocKind; mime: DocMime; size: number };

/**
 * Whether the picked files are exactly what this kind of seller needs, each an
 * image or a PDF under the size cap. Returns the reason in English when not.
 */
export function checkPlan(capacity: SellerCapacity, files: { kind: unknown; mime: unknown; size: unknown }[]): string | null {
  const need = REQUIRED[capacity];
  if (files.length !== need.length) return "Add every document on the list.";
  const kinds = new Set(files.map((f) => f.kind));
  if (kinds.size !== need.length || need.some((k) => !kinds.has(k))) return "Add every document on the list.";
  for (const f of files) {
    if (!isDocMime(f.mime)) return "Each document must be a photo (JPG, PNG or WebP) or a PDF.";
    if (typeof f.size !== "number" || !Number.isFinite(f.size) || f.size <= 0) return "One of the files is empty.";
    if (f.size > MAX_BYTES) return "Each file must be 10 MB or smaller.";
  }
  return null;
}

/** Where one document waits for review: the business, the request, the kind. Every part is checked by the caller. */
export const docPath = (businessId: string, requestId: string, kind: DocKind, mime: DocMime) =>
  `${businessId}/${requestId}/${kind}.${DOC_TYPES[mime]}`;

/** The file's own first bytes, so a renamed file of another type is turned away. */
export function sniffMime(head: Uint8Array): DocMime | null {
  const at = (i: number, ...bytes: number[]) => bytes.every((b, j) => head[i + j] === b);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  return null;
}

/** The broker an agent works under: a name, trimmed, 2 to 120 characters. */
export function brokerName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim();
  return name.length >= 2 && name.length <= 120 ? name : null;
}

export type RequestStatus = "uploading" | "pending" | "approved" | "rejected" | "expired" | "withdrawn";
