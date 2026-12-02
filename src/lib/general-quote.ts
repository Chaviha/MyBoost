import { uid } from "@/lib/format";
import type { QuoteLineItem } from "@/lib/types";

/**
 * Pure helpers for the General quotation (sections, totals, VAT line, edit round-trip).
 * Used by components/general-quotation-builder.tsx and the Quotations wizard.
 */

export type GeneralSection = "product" | "dxf" | "credit" | "fabrication" | "labour" | "vat";
export type GeneralVat = { apply: boolean; rate: string };

export const DEFAULT_VAT_RATE = "16";

export const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function sectionOf(li: QuoteLineItem): GeneralSection {
  const s = li.meta?.section;
  return typeof s === "string" ? (s as GeneralSection) : "product";
}

/** Totals for the grand-total panel and for saving the quote. */
export function generalTotals(items: QuoteLineItem[], vat: GeneralVat) {
  const sum = (sec: GeneralSection) =>
    r2(items.filter((li) => sectionOf(li) === sec).reduce((s, li) => s + Number(li.amount || 0), 0));
  const products = sum("product");
  const dxf = sum("dxf");
  const fabrication = sum("fabrication");
  const labour = sum("labour");
  const credits = Math.abs(sum("credit")); // stored as negative amounts
  const subtotal = r2(products + dxf + fabrication + labour - credits);
  const rate = Math.max(0, Number(vat.rate) || 0);
  const vatAmount = vat.apply ? r2((subtotal * rate) / 100) : 0;
  return { products, dxf, fabrication, labour, credits, subtotal, rate, vatAmount, grand: r2(subtotal + vatAmount) };
}

/** Items to persist: the working lines plus a computed VAT line (when VAT applies). */
export function withVatLine(items: QuoteLineItem[], vat: GeneralVat): QuoteLineItem[] {
  const t = generalTotals(items, vat);
  if (!vat.apply || t.vatAmount === 0) return items;
  return [
    ...items,
    {
      line_id: uid("LI"),
      description: `VAT (${t.rate}%)`,
      qty: 1,
      unit: "VAT",
      rate: t.vatAmount,
      amount: t.vatAmount,
      meta: { section: "vat", rate: t.rate, base: t.subtotal },
    },
  ];
}

/** Rebuild working state when editing a saved quote (strips the computed VAT line back out). */
export function initGeneralState(
  lineItems: QuoteLineItem[] | undefined,
  legacyTotal: number,
): { items: QuoteLineItem[]; vat: GeneralVat } {
  const all = lineItems || [];
  const vatLine = all.find((li) => li.meta?.section === "vat");
  const rest = all.filter((li) => li.meta?.section !== "vat");
  if (vatLine) {
    return { items: rest, vat: { apply: true, rate: String(vatLine.meta?.rate ?? DEFAULT_VAT_RATE) } };
  }
  if (rest.length) return { items: rest, vat: { apply: false, rate: DEFAULT_VAT_RATE } };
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
      vat: { apply: false, rate: DEFAULT_VAT_RATE },
    };
  }
  return { items: [], vat: { apply: true, rate: DEFAULT_VAT_RATE } };
}
