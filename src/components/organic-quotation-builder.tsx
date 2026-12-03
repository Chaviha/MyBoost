import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { money, uid } from "@/lib/format";
import { generalTotals, r2, type GeneralPricing } from "@/lib/general-quote";
import type { QuoteLineItem } from "@/lib/types";

/**
 * Organic quotation — free-form lines: description, qty (and the price needed to get a total),
 * one VAT setting for the whole quote, and the quote's Notes field (rendered by the wizard).
 * Saved as ordinary QuoteLineItems plus a computed VAT line, like the General quote.
 */
type Props = {
  items: QuoteLineItem[];
  onAdd: (li: QuoteLineItem) => void;
  onRemove: (id: string) => void;
  pricing: GeneralPricing;
  onPricingChange: (v: GeneralPricing) => void;
};

export function OrganicQuotationBuilder({ items, onAdd, onRemove, pricing, onPricingChange }: Props) {
  const [desc, setDesc] = useState("");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");
  // Margin / discount do not exist on an organic quote.
  const totals = generalTotals(items, { ...pricing, margin: "0", discount: "0" });

  function add() {
    const q = Number(qty);
    const p = Number(price);
    if (!desc.trim()) return toast.error("Enter a description.");
    if (!(q > 0)) return toast.error("Quantity must be more than zero.");
    if (!(p > 0)) return toast.error("Enter a price more than zero.");
    onAdd({
      line_id: uid("LI"),
      description: desc.trim(),
      qty: q,
      unit: "unit",
      rate: p,
      amount: r2(q * p),
      meta: { section: "product" },
    });
    setDesc("");
    setQty("1");
    setPrice("");
  }

  return (
    <div className="mb-3">
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_6rem_9rem]">
          <Field label="Description">
            <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What is being quoted" />
          </Field>
          <Field label="Qty">
            <Input type="number" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
          <Field label="Price each (KSh)">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0.00"
            />
          </Field>
        </div>
        <Button type="button" size="sm" onClick={add}>
          + Add line
        </Button>

        {items.length > 0 && (
          <div className="mt-3 flex flex-col gap-1.5">
            {items.map((li) => (
              <div
                key={li.line_id}
                className="flex items-center justify-between gap-2 rounded-md bg-canvas px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate">{li.description}</p>
                  <p className="text-xs text-ink-muted">
                    {li.qty} × {money(li.rate)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-medium tabular-nums">{money(li.amount)}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${li.description}`}
                    onClick={() => onRemove(li.line_id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="mt-3 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="VAT rate (%)">
            <Input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={pricing.rate}
              onChange={(e) => onPricingChange({ ...pricing, rate: e.target.value })}
            />
          </Field>
          <Field label="Apply VAT?">
            <Select
              value={pricing.apply ? "yes" : "no"}
              onChange={(e) => onPricingChange({ ...pricing, apply: e.target.value === "yes" })}
            >
              <option value="yes">Yes — add VAT</option>
              <option value="no">No — VAT exclusive / zero-rated</option>
            </Select>
          </Field>
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-ink-muted">Subtotal</span>
            <span className="tabular-nums">{money(totals.subtotal)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-muted">{pricing.apply ? `VAT (${totals.rate}%)` : "VAT (not applied)"}</span>
            <span className="tabular-nums">{money(totals.vatAmount)}</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
