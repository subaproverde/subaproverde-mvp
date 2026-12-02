export const recoveryLimits = {
  claims: 0.01,
  mediations: 0.005,
  cancellations: 0.005,
  delays: 0.06,
};

export function medalRecovery(count: number | null, rate: number | null, limit: number) {
  if (rate === null || !Number.isFinite(rate) || rate < 0 || rate > 1) {
    return { state: "unavailable", removals: null, reduction: null } as const;
  }

  if (rate < limit) {
    return { state: "reached", removals: 0, reduction: 0 } as const;
  }

  const reduction = (rate - limit) * 100;
  if (count === null || !Number.isSafeInteger(count) || count <= 0) {
    return { state: "above", removals: null, reduction } as const;
  }

  // Infer this metric's base from its count and reported rate. The official
  // threshold is exclusive, so an exact tie requires one more removal.
  const distance = count * ((rate - limit) / rate);
  const nearest = Math.round(distance);
  const stableDistance = Math.abs(distance - nearest) < 1e-9 ? nearest : distance;
  return { state: "above", removals: Math.min(count, Math.floor(stableDistance) + 1), reduction } as const;
}
