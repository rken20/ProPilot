/**
 * A listing's size and rooms: floor area, lot area, bedrooms and bathrooms.
 * All optional. They show on the listing and let "Compare my price nearby"
 * run in one click. Pure, so the form, the save action and the tests share it.
 */
import type { Say } from "./lang";

export const SIZE_FIELDS = ["floorArea", "lotArea", "bedrooms", "bathrooms"] as const;
export type SizeField = (typeof SIZE_FIELDS)[number];

const RULES: Record<SizeField, { min: number; max: number; whole: boolean; column: string; error: [english: string, taglish: string] }> = {
  floorArea: { min: 5, max: 100_000, whole: false, column: "floor_area_sqm", error: ["Enter the floor area in square meters, e.g. 120", "Ilagay ang floor area sa square meters, hal. 120"] },
  lotArea: { min: 5, max: 10_000_000, whole: false, column: "lot_area_sqm", error: ["Enter the lot area in square meters, e.g. 150", "Ilagay ang lot area sa square meters, hal. 150"] },
  bedrooms: { min: 0, max: 50, whole: true, column: "bedrooms", error: ["A whole number, e.g. 3", "Buong number, hal. 3"] },
  bathrooms: { min: 0, max: 50, whole: true, column: "bathrooms", error: ["A whole number, e.g. 2", "Buong number, hal. 2"] },
};

export type SizeRow = { floor_area_sqm: number | null; lot_area_sqm: number | null; bedrooms: number | null; bathrooms: number | null };

/** "1,250.5" → 1250.5; "" → null; anything else that isn't a number → NaN. */
function toNumber(raw: string): number | null {
  const s = raw.replace(/,/g, "").replace(/\s*(sqm|sq\.?\s*m\.?|m2|m²)\s*$/i, "").trim();
  if (s === "") return null;
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : Number.NaN;
}

/** What the form's size boxes hold, as database columns, or an error for each box that can't be read. */
export function readSize(values: Partial<Record<SizeField, string>>, say: Say = (english) => english): { ok: true; row: SizeRow } | { ok: false; errors: Partial<Record<SizeField, string>> } {
  const row: Record<string, number | null> = {};
  const errors: Partial<Record<SizeField, string>> = {};
  for (const key of SIZE_FIELDS) {
    const rule = RULES[key];
    const n = toNumber(values[key] ?? "");
    if (n !== null && (Number.isNaN(n) || n < rule.min || n > rule.max || (rule.whole && !Number.isInteger(n)))) errors[key] = say(...rule.error);
    else row[rule.column] = n === null ? null : rule.whole ? n : Math.round(n * 100) / 100;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, row: row as SizeRow };
}

/** Saved columns back into the form's boxes. */
export function sizeValues(p: Partial<Record<keyof SizeRow, unknown>>): Record<SizeField, string> {
  const show = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? "" : String(Number(v)));
  return { floorArea: show(p.floor_area_sqm), lotArea: show(p.lot_area_sqm), bedrooms: show(p.bedrooms), bathrooms: show(p.bathrooms) };
}

/** Short facts for a listing: ["120 sqm floor", "150 sqm lot", "3 bedrooms", "2 bathrooms"]. Empty when nothing was given. */
export function sizeFacts(p: Partial<Record<keyof SizeRow, unknown>>, say: Say = (english) => english): string[] {
  const n = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const floor = n(p.floor_area_sqm);
  const lot = n(p.lot_area_sqm);
  const beds = n(p.bedrooms);
  const baths = n(p.bathrooms);
  const area = (v: number) => v.toLocaleString("en-PH", { maximumFractionDigits: 2 });
  return [
    floor !== null ? say(`${area(floor)} sqm floor area`, `${area(floor)} sqm floor area`) : null,
    lot !== null ? say(`${area(lot)} sqm lot`, `${area(lot)} sqm lot`) : null,
    beds !== null ? (beds === 0 ? "Studio" : say(`${beds} bedroom${beds === 1 ? "" : "s"}`, `${beds} bedroom${beds === 1 ? "" : "s"}`)) : null,
    baths !== null && baths > 0 ? say(`${baths} bathroom${baths === 1 ? "" : "s"}`, `${baths} bathroom${baths === 1 ? "" : "s"}`) : null,
  ].filter((x): x is string => x !== null);
}
