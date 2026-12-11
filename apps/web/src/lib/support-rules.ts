/** What a support request can be about. The ids are the database's. */
export const SUPPORT_CATEGORIES = [
  { id: "bug", label: "Something isn't working", labelTl: "May hindi gumagana" },
  { id: "account", label: "My account or sign-in", labelTl: "Account o sign-in ko" },
  { id: "billing", label: "My plan or a payment", labelTl: "Plan o bayad ko" },
  { id: "other", label: "Something else", labelTl: "Iba pa" },
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number]["id"];

export const categoryLabel = (id: string) => SUPPORT_CATEGORIES.find((c) => c.id === id)?.label ?? id;
