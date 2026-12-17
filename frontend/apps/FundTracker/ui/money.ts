/** Exact decimal-string money helpers shared by the Fund Tracker dashboards. */
const money = /^\d{1,30}(?:\.\d{1,2})?$/;
export const validMoney = (value: unknown): value is string => typeof value === "string" && money.test(value);
export const formatAmount = (value: unknown) => {
  if (!validMoney(value)) return "—";
  const [whole, fraction = ""] = value.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + fraction.padEnd(2, "0");
};
export const peso = (value: unknown) => validMoney(value) ? "₱" + formatAmount(value) : "—";
export const pesoWhole = (value: unknown) => {
  if (!validMoney(value)) return "";
  const cents = amountCents(value);
  return "₱" + ((cents + 50n) / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
};
export const amountCents = (value: unknown) => {
  if (!validMoney(value)) return 0n;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
};
export const centsToDecimal = (cents: bigint) => {
  const absolute = cents < 0n ? -cents : cents;
  return (absolute / 100n).toString() + "." + (absolute % 100n).toString().padStart(2, "0");
};
/** Axis and headline labels only; never used for a figure someone must reconcile. */
export const pesoCompact = (cents: bigint) => {
  const value = Number(cents) / 100;
  const absolute = Math.abs(value);
  const text = absolute >= 1e9 ? (absolute / 1e9).toFixed(2) + "B" : absolute >= 1e6 ? (absolute / 1e6).toFixed(2) + "M"
    : absolute >= 1e3 ? (absolute / 1e3).toFixed(2) + "K" : absolute.toFixed(2);
  return (value < 0 ? "-₱" : "₱") + text;
};
/** Liquidated ÷ requested, in hundredths of a percent; null when nothing was requested. */
export const utilization = (analytics: any): number | null => {
  const requested = amountCents(analytics?.requestedTotal);
  return requested > 0n ? Number((amountCents(analytics?.spentTotal) * 10000n + requested / 2n) / requested) : null;
};
export const percentLabel = (basisPoints: number | null) => basisPoints === null ? "—" : (basisPoints / 100).toFixed(2) + "%";
/** Round an axis maximum up to 1, 2, 2.5 or 5 × 10ⁿ per step. */
export function axisScale(maximum: number, steps = 6) {
  if (!(maximum > 0)) return { max: 1, step: 1 / steps, ticks: steps };
  const raw = maximum / steps;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= raw) || raw;
  const ticks = Math.max(1, Math.ceil(maximum / step));
  return { max: step * ticks, step, ticks };
}
