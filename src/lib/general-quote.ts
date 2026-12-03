import { uid } from "@/lib/format";
import type { QuoteLineItem } from "@/lib/types";

/**
 * Pure helpers for the General quotation (sections, totals, adjustment lines, edit round-trip).
 * Used by components/general-quotation-builder.tsx and the Quotations wizard.
 *
 * Calculation order:
 *   sections subtotal
 *   + profit margin %   (on the subtotal)
 *   − discount %        (on subtotal + profit)
 *   + VAT %             (on the discounted amount, only if applied)
 */

export type GeneralSection =
  | "product"
  | "dxf"
  | "reusable"
  | "fabrication"
  | "labour"
  | "profit"
  | "discount"
  | "vat";

export type GeneralPricing = {
  /** Profit margin % added on top of the subtotal. */
  margin: string;
  /** Discount % taken off (subtotal + profit). */
  discount: string;
  apply: boolean;
  /** VAT rate %. */
  rate: string;
};

export const DEFAULT_VAT_RATE = "16";
export const DEFAULT_PRICING: GeneralPricing = { margin: "0", discount: "0", apply: true, rate: DEFAULT_VAT_RATE };

export const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const pct = (v: string, max = 1000) => Math.min(max, Math.max(0, Number(v) || 0));

const ADJUSTMENT_SECTIONS: GeneralSection[] = ["profit", "discount", "vat"];

export function sectionOf(li: QuoteLineItem): GeneralSection {
  const s = li.meta?.section;
  if (s === "credit") return "reusable"; // lines saved by an earlier version
  return typeof s === "string" ? (s as GeneralSection) : "product";
}

/** Totals for the grand-total panel and for saving the quote. */
export function generalTotals(items: QuoteLineItem[], pricing: GeneralPricing) {
  const sum = (sec: GeneralSection) =>
    r2(items.filter((li) => sectionOf(li) === sec).reduce((s, li) => s + Number(li.amount || 0), 0));
  const products = sum("product");
  const dxf = sum("dxf");
  const fabrication = sum("fabrication");
  const labour = sum("labour");
  const reusable = Math.abs(sum("reusable")); // always a positive amount added to the quote
  const subtotal = r2(products + dxf + fabrication + labour + reusable);

  const marginRate = pct(pricing.margin);
  const profit = r2((subtotal * marginRate) / 100);
  const discountRate = pct(pricing.discount, 100);
  const discount = r2(((subtotal + profit) * discountRate) / 100);
  const taxable = r2(subtotal + profit - discount);

  const rate = pct(pricing.rate, 100);
  const vatAmount = pricing.apply ? r2((taxable * rate) / 100) : 0;
  return {
    products,
    dxf,
    fabrication,
    labour,
    reusable,
    subtotal,
    marginRate,
    profit,
    discountRate,
    discount,
    taxable,
    rate,
    vatAmount,
    grand: r2(taxable + vatAmount),
  };
}

/** Items to persist: the working lines plus computed profit / discount / VAT lines (when non-zero). */
export function withAdjustmentLines(items: QuoteLineItem[], pricing: GeneralPricing): QuoteLineItem[] {
  const t = generalTotals(items, pricing);
  const out = [...items];
  if (t.profit !== 0) {
    out.push({
      line_id: uid("LI"),
      description: `Profit margin (${t.marginRate}%)`,
      qty: 1,
      unit: "%",
      rate: t.profit,
      amount: t.profit,
      meta: { section: "profit", rate: t.marginRate, base: t.subtotal },
    });
  }
  if (t.discount !== 0) {
    out.push({
      line_id: uid("LI"),
      description: `Discount (${t.discountRate}%)`,
      qty: 1,
      unit: "%",
      rate: -t.discount,
      amount: -t.discount,
      meta: { section: "discount", rate: t.discountRate, base: r2(t.subtotal + t.profit) },
    });
  }
  if (pricing.apply && t.vatAmount !== 0) {
    out.push({
      line_id: uid("LI"),
      description: `VAT (${t.rate}%)`,
      qty: 1,
      unit: "VAT",
      rate: t.vatAmount,
      amount: t.vatAmount,
      meta: { section: "vat", rate: t.rate, base: t.taxable },
    });
  }
  return out;
}

/** Rebuild working state when editing a saved quote (strips the computed adjustment lines back out). */
export function initGeneralState(
  lineItems: QuoteLineItem[] | undefined,
  legacyTotal: number,
): { items: QuoteLineItem[]; pricing: GeneralPricing } {
  const all = lineItems || [];
  const findAdj = (sec: GeneralSection) => all.find((li) => li.meta?.section === sec);
  const vatLine = findAdj("vat");
  const profitLine = findAdj("profit");
  const discountLine = findAdj("discount");
  const rest = all
    .filter((li) => !ADJUSTMENT_SECTIONS.includes(sectionOf(li)))
    .map((li) =>
      sectionOf(li) === "reusable" && (li.amount < 0 || li.rate < 0)
        ? {
            ...li,
            rate: Math.abs(li.rate),
            amount: Math.abs(li.amount),
            meta: { ...(li.meta || {}), section: "reusable" },
          }
        : li,
    );

  const pricing: GeneralPricing = {
    margin: profitLine ? String(profitLine.meta?.rate ?? 0) : "0",
    discount: discountLine ? String(discountLine.meta?.rate ?? 0) : "0",
    apply: Boolean(vatLine),
    rate: vatLine ? String(vatLine.meta?.rate ?? DEFAULT_VAT_RATE) : DEFAULT_VAT_RATE,
  };

  if (rest.length) return { items: rest, pricing };
  // Older "General" quotes only stored a single total — keep it as one line so nothing is lost.
  if (legacyTotal > 0) {
    return {
      items: [
        {
          line_id: uid("LI"),
          description: "Quotation total (previous single-amount quote)",
          qty: 1,
          unit: "job",
          rate: legacyTotal,
          amount: legacyTotal,
          meta: { section: "product" },
        },
      ],
      pricing: { ...DEFAULT_PRICING, apply: false },
    };
  }
  return { items: [], pricing: { ...DEFAULT_PRICING } };
}
