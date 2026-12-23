const MAX_REQUEST_NAME_LENGTH = 250;
const COMPANY_CODE_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
function amountToCents(value) {
  const amount = String(value ?? "").trim();
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(amount)) return null;
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
}
function formatAmount(cents) {
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return whole + "." + (cents % 100n).toString().padStart(2, "0");
}
function summarizeCategories(categories, maxLength) {
  const fullSummary = categories.join(", ");
  if (fullSummary.length <= maxLength) return fullSummary;
  const visible = [];
  for (let index = 0; index < categories.length; index += 1) {
    const candidate = [...visible, categories[index]].join(", ");
    const remaining = categories.length - index - 1;
    const marker = remaining > 0 ? ", +" + remaining + " more" : "";
    if (candidate.length + marker.length > maxLength) break;
    visible.push(categories[index]);
  }
  if (visible.length === 0) return categories[0].slice(0, maxLength);
  return visible.join(", ") + " +" + (categories.length - visible.length) + " more";
}
/** Generates the title from expense categories, company account code, and exact total amount. */
export function generateFRTRequestName({ companyCode, items } = {}) {
  const company = String(companyCode ?? "").trim();
  if (!COMPANY_CODE_PATTERN.test(company) || !Array.isArray(items) ||
      items.length < 1 || items.length > 100) return "";
  const itemCategories = items.map(item => String(item?.category ?? "").trim());
  if (itemCategories.some(category => category.length < 1 || category.length > 180)) return "";
  const categories = [...new Set(itemCategories)];
  let totalCents = 0n;
  for (const item of items) {
    const cents = amountToCents(item?.amount);
    if (cents === null || cents <= 0n) return "";
    totalCents += cents;
  }
  if (totalCents <= 0n || totalCents > 99999999999999n) return "";
  const suffix = " - " + company + " - " + formatAmount(totalCents);
  const categoryLimit = MAX_REQUEST_NAME_LENGTH - suffix.length;
  if (categoryLimit < 1) return "";
  return summarizeCategories(categories, categoryLimit) + suffix;
}
