export const recoveryLimits = {
  claims: 0.01,
  mediations: 0.005,
  cancellations: 0.005,
  delays: 0.06,
};

export const greenRecoveryLimits: Record<keyof typeof recoveryLimits, number> = {
  claims: 0.02,
  mediations: 0.015,
  cancellations: 0.015,
  delays: 0.10,
};

export function recoveryForLimit(count: number | null, rate: number | null, limit: number, inclusive: boolean) {
  if (rate === null || !Number.isFinite(rate) || rate < 0 || rate > 1) {
    return { state: "unavailable", removals: null, reduction: null } as const;
  }

  if (rate < limit || (inclusive && rate === limit)) {
    return { state: "reached", removals: 0, reduction: 0 } as const;
  }

  const reduction = (rate - limit) * 100;
  if (count === null || !Number.isSafeInteger(count) || count <= 0) {
    return { state: "above", removals: null, reduction } as const;
  }

  // Infer this metric's base from its count and reported rate. An exclusive
  // threshold requires one more removal if the calculated rate lands on it.
  const distance = count * ((rate - limit) / rate);
  const nearest = Math.round(distance);
  const stableDistance = Math.abs(distance - nearest) < 1e-9 ? nearest : distance;
  const removals = inclusive ? Math.ceil(stableDistance) : Math.floor(stableDistance) + 1;
  return { state: "above", removals: Math.min(count, Math.max(1, removals)), reduction } as const;
}
