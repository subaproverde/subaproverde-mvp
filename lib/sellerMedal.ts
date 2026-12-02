export const sellerMedals = {
  silver: "Mercado Líder",
  gold: "Mercado Líder Gold",
  platinum: "Mercado Líder Platinum",
};

export type SellerMedalTier = keyof typeof sellerMedals;
export type SellerMedal = {
  tier: SellerMedalTier | null;
  state: "active" | "previous" | "none" | "unavailable";
};

export function sellerMedalTier(value: unknown): SellerMedalTier | null {
  const tier = typeof value === "string" ? value.trim().toLowerCase() : "";
  return tier === "silver" || tier === "gold" || tier === "platinum" ? tier : null;
}