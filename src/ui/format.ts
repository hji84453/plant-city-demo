export function formatSignedRate(value: number): string {
  const rounded = Math.round(value);
  if (rounded === 0) return "0";
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded}`;
}

export function formatNumber(value: number): string {
  return Number.isInteger(value) ? `${value}` : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function formatRateFormula(resourceName: string, baseRate: number, factors: { label: string; multiplier: number }[]): string {
  const base = `${resourceName}${formatNumber(baseRate)}/s`;
  if (!factors.length) return base;
  const multiplierText = factors.map((factor) => `x${formatNumber(factor.multiplier)}(${factor.label})`).join("");
  const finalRate = factors.reduce((rate, factor) => rate * factor.multiplier, baseRate);
  return `${base} ${multiplierText}=${formatNumber(finalRate)}/s`;
}
