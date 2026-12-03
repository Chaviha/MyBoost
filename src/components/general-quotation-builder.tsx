import { ChevronDown, Copy, Search, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { money, uid } from "@/lib/format";
import {
  generalTotals,
  r2,
  sectionOf,
  type GeneralPricing,
  type GeneralSection,
} from "@/lib/general-quote";
import { cn } from "@/lib/utils";
import { CustomizerQuoteBuilder } from "@/components/customizer-quote-builder";
import type { MarketplaceProduct, Product, QuoteLineItem } from "@/lib/types";

/**
 * General quotation builder — the multi-section quote from myboost-quotation.html
 * (Products · DXF/CNC · Reusable material · Fabrication · Labour/extras · VAT)
 * rebuilt on the app's design system. Everything is stored as ordinary QuoteLineItems,
 * tagged with `meta.section`, so totals, sharing, export and acceptance work unchanged.
 */

// ── UI ──────────────────────────────────────────────────────────────────────

type Props = {
  products: MarketplaceProduct[];
  /** This business's own products (customizer products are picked from these). */
  customizerProducts: Product[];
  items: QuoteLineItem[];
  onAdd: (li: QuoteLineItem) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  pricing: GeneralPricing;
  onPricingChange: (v: GeneralPricing) => void;
  projectRef: string;
  onProjectRefChange: (v: string) => void;
  /** The DXF / CNC pricing builder (rendered inside section 2). */
  dxfSlot: ReactNode;
};

export function GeneralQuotationBuilder({
  products,
  customizerProducts,
  items,
  onAdd,
  onRemove,
  onClear,
  pricing,
  onPricingChange,
  projectRef,
  onProjectRefChange,
  dxfSlot,
}: Props) {
  const [open, setOpen] = useState<Set<string>>(new Set(["product"]));
  const totals = generalTotals(items, pricing);

  function toggle(id: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const linesIn = (sec: GeneralSection) => items.filter((li) => sectionOf(li) === sec);
  const countBadge = (sec: GeneralSection, label = "item") => {
    const n = linesIn(sec).length;
    return n ? `${n} ${label}${n === 1 ? "" : "s"}` : "none yet";
  };

  function copySummary() {
    const lines = [
      `Quotation summary${projectRef.trim() ? ` — ${projectRef.trim()}` : ""}`,
      `Products: ${money(totals.products)}`,
      `CNC / DXF cutting: ${money(totals.dxf)}`,
      `Fabrication: ${money(totals.fabrication)}`,
      `Labour & extras: ${money(totals.labour)}`,
      `Reusable material: ${money(totals.reusable)}`,
      `Subtotal: ${money(totals.subtotal)}`,
      ...(totals.profit ? [`+ Profit margin (${totals.marginRate}%): ${money(totals.profit)}`] : []),
      ...(totals.discount ? [`− Discount (${totals.discountRate}%): ${money(totals.discount)}`] : []),
      pricing.apply ? `+ VAT (${totals.rate}%): ${money(totals.vatAmount)}` : "VAT: not applied",
      `GRAND TOTAL: ${money(totals.grand)}`,
    ];
    navigator.clipboard
      .writeText(lines.join("\n"))
      .then(() => toast.success("Summary copied."))
      .catch(() => toast.error("Could not copy to clipboard."));
  }

  return (
    <div className="mb-3">
      <Field label="Project / reference" hint="optional — added to the notes">
        <Input
          value={projectRef}
          onChange={(e) => onProjectRefChange(e.target.value)}
          placeholder="e.g. Gate fabrication — Karen site"
        />
      </Field>

      <div className="flex flex-col gap-2">
        <Section
          n={1}
          title="Products"
          badge={countBadge("product")}
          done={linesIn("product").length > 0}
          open={open.has("product")}
          onToggle={() => toggle("product")}
        >
          <ProductSection products={products} onAdd={onAdd} />
          <SectionLines items={linesIn("product")} onRemove={onRemove} subtotal={totals.products} label="Products subtotal" />
        </Section>

        <Section
          n={2}
          title="DXF / CNC cut cost"
          badge={countBadge("dxf", "job")}
          done={linesIn("dxf").length > 0}
          open={open.has("dxf")}
          onToggle={() => toggle("dxf")}
        >
          {dxfSlot}
          <SectionLines items={linesIn("dxf")} onRemove={onRemove} subtotal={totals.dxf} label="CNC cutting subtotal" />
        </Section>

        <Section
          n={3}
          title="Reusable material"
          badge={countBadge("reusable")}
          done={linesIn("reusable").length > 0}
          open={open.has("reusable")}
          onToggle={() => toggle("reusable")}
        >
          <p className="mb-3 text-xs text-ink-muted">
            Reusable plates, offcuts or segments included in this quote. Pick a product built with
            the customizer, change its unlocked inputs, and add it — the catalogue item itself is not
            changed.
          </p>
          <CustomizerQuoteBuilder
            products={customizerProducts}
            onAdd={(li) =>
              onAdd({
                ...li,
                description: `Reusable: ${li.description}`,
                rate: r2(Math.abs(li.rate)),
                amount: r2(Math.abs(li.amount)),
                meta: { ...(li.meta || {}), section: "reusable" },
              })
            }
          />
          <p className="mb-2 mt-1 text-xs font-medium text-ink-muted">Or enter reusable material manually</p>
          <SimpleLineForm
            descLabel="Description"
            descPlaceholder="e.g. Segment 2.00 plate"
            qtyLabel="Qty / area"
            qtyStep="0.01"
            valueLabel="Value (KSh)"
            addLabel="+ Add reusable material"
            onSubmit={(description, qty, value) =>
              onAdd({
                line_id: uid("LI"),
                description,
                qty,
                unit: "unit",
                rate: r2(value / (qty || 1)),
                amount: r2(value),
                meta: { section: "reusable" },
              })
            }
          />
          <SectionLines items={linesIn("reusable")} onRemove={onRemove} subtotal={totals.reusable} label="Reusable material subtotal" />
        </Section>

        <Section
          n={4}
          title="Fabrication costs"
          badge={countBadge("fabrication")}
          done={linesIn("fabrication").length > 0}
          open={open.has("fabrication")}
          onToggle={() => toggle("fabrication")}
        >
          <p className="mb-3 text-xs text-ink-muted">
            Welding, bending, drilling, assembly and other fabrication operations.
          </p>
          <SimpleLineForm
            descLabel="Operation"
            descPlaceholder="e.g. MIG welding, press brake"
            qtyLabel="Hours / units"
            qtyStep="0.25"
            valueLabel="Rate (KSh)"
            addLabel="+ Add fabrication"
            onSubmit={(description, qty, rate) =>
              onAdd({
                line_id: uid("LI"),
                description,
                qty,
                unit: "unit",
                rate,
                amount: r2(qty * rate),
                meta: { section: "fabrication" },
              })
            }
          />
          <SectionLines items={linesIn("fabrication")} onRemove={onRemove} subtotal={totals.fabrication} label="Fabrication subtotal" />
        </Section>

        <Section
          n={5}
          title="Labour / extras"
          badge={countBadge("labour")}
          done={linesIn("labour").length > 0}
          open={open.has("labour")}
          onToggle={() => toggle("labour")}
        >
          <p className="mb-3 text-xs text-ink-muted">
            Labour, transport, consumables, packaging, delivery or any other extras.
          </p>
          <SimpleLineForm
            descLabel="Description"
            descPlaceholder="e.g. Labour, transport, delivery"
            qtyLabel="Qty"
            qtyStep="0.5"
            valueLabel="Amount each (KSh)"
            addLabel="+ Add extra"
            onSubmit={(description, qty, amount) =>
              onAdd({
                line_id: uid("LI"),
                description,
                qty,
                unit: "unit",
                rate: amount,
                amount: r2(qty * amount),
                meta: { section: "labour" },
              })
            }
          />
          <SectionLines items={linesIn("labour")} onRemove={onRemove} subtotal={totals.labour} label="Labour & extras subtotal" />
        </Section>

        <Section
          n={6}
          title="Profit margin, discount & VAT"
          badge={[
            totals.marginRate ? `+${totals.marginRate}%` : "",
            totals.discountRate ? `−${totals.discountRate}%` : "",
            pricing.apply ? `VAT ${totals.rate}%` : "no VAT",
          ]
            .filter(Boolean)
            .join(" · ")}
          done={Boolean(totals.marginRate || totals.discountRate || pricing.apply)}
          open={open.has("pricing")}
          onToggle={() => toggle("pricing")}
        >
          <p className="mb-3 text-xs text-ink-muted">
            Applied in order: subtotal + profit margin − discount + VAT (if applied).
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="+ Profit margin (%)" hint="added to the subtotal">
              <Input
                type="number"
                min={0}
                step="0.5"
                value={pricing.margin}
                onChange={(e) => onPricingChange({ ...pricing, margin: e.target.value })}
              />
            </Field>
            <Field label="− Discount (%)" hint="taken off subtotal + profit">
              <Input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={pricing.discount}
                onChange={(e) => onPricingChange({ ...pricing, discount: e.target.value })}
              />
            </Field>
            <Field label="+ VAT rate (%)">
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
          <div className="flex flex-col gap-1 rounded-md bg-canvas px-3 py-2 text-sm">
            <TotalRow label="Profit margin" value={`+ ${money(totals.profit)}`} />
            <TotalRow label="Discount" value={`− ${money(totals.discount)}`} />
            <TotalRow label="VAT amount" value={`+ ${money(totals.vatAmount)}`} />
          </div>
        </Section>
      </div>

      {/* Grand total */}
      <Card className="mt-4 p-4">
        <div className="flex flex-col gap-1 text-sm">
          <TotalRow label="Products" value={money(totals.products)} />
          <TotalRow label="CNC / DXF cutting" value={money(totals.dxf)} />
          <TotalRow label="Fabrication" value={money(totals.fabrication)} />
          <TotalRow label="Labour & extras" value={money(totals.labour)} />
          <TotalRow label="Reusable material" value={money(totals.reusable)} />
          <TotalRow label="Subtotal" value={money(totals.subtotal)} className="mt-1 border-t border-ink/10 pt-2" />
          <TotalRow label={`+ Profit margin (${totals.marginRate}%)`} value={money(totals.profit)} />
          <TotalRow label={`− Discount (${totals.discountRate}%)`} value={`− ${money(totals.discount)}`} className="text-forest" />
          <TotalRow
            label={pricing.apply ? `+ VAT (${totals.rate}%)` : "+ VAT (not applied)"}
            value={money(totals.vatAmount)}
          />
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-ink/10 pt-3">
          <p className="font-medium">Grand total</p>
          <p className="text-xl font-semibold tabular-nums text-forest">{money(totals.grand)}</p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={copySummary}>
            <Copy className="size-4" /> Copy summary
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!items.length}
            onClick={() => {
              if (window.confirm("Clear every line in this quotation?")) {
                onClear();
                toast.message("Quotation lines cleared.");
              }
            }}
          >
            <Trash2 className="size-4" /> Clear all
          </Button>
        </div>
      </Card>
    </div>
  );
}

function TotalRow({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between", className)}>
      <span className="text-ink-muted">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

function Section({
  n,
  title,
  badge,
  done,
  open,
  onToggle,
  children,
}: {
  n: number;
  title: string;
  badge: string;
  done: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <Card className={cn("overflow-hidden", open && "ring-1 ring-forest/30")}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-leaf/40"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold",
              open ? "bg-forest text-forest-fg" : "bg-leaf text-forest",
            )}
          >
            {n}
          </span>
          <span className="truncate font-medium">{title}</span>
          <Badge tone={done ? "forest" : "neutral"} className="normal-case">
            {badge}
          </Badge>
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-ink-muted transition-transform", open && "rotate-180")} />
      </button>
      {open ? <div className="border-t border-ink/10 p-4">{children}</div> : null}
    </Card>
  );
}

/** Added lines for one section, with remove buttons and a subtotal. */
function SectionLines({
  items,
  onRemove,
  subtotal,
  label,
}: {
  items: QuoteLineItem[];
  onRemove: (id: string) => void;
  subtotal: number;
  label: string;
}) {
  if (!items.length) return null;
  return (
    <div className="mt-3">
      <div className="flex flex-col gap-1.5">
        {items.map((li) => (
          <div
            key={li.line_id}
            className="flex items-center justify-between gap-2 rounded-md bg-canvas px-3 py-2 text-sm"
          >
            <div className="min-w-0">
              <p className="truncate">{li.description}</p>
              <p className="text-xs text-ink-muted">
                {li.qty} × {money(Math.abs(li.rate))}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className={cn("font-medium tabular-nums", li.amount < 0 && "text-forest")}>
                {li.amount < 0 ? `− ${money(Math.abs(li.amount))}` : money(li.amount)}
              </span>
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
      <div className="mt-2 flex items-center justify-between rounded-md border border-ink/10 px-3 py-2 text-sm">
        <span className="text-ink-muted">{label}</span>
        <span className={cn("font-semibold tabular-nums", subtotal < 0 && "text-forest")}>
          {subtotal < 0 ? `− ${money(Math.abs(subtotal))}` : money(subtotal)}
        </span>
      </div>
    </div>
  );
}

/** description + qty + value row shared by reusable material, fabrication and labour/extras. */
function SimpleLineForm({
  descLabel,
  descPlaceholder,
  qtyLabel,
  qtyStep,
  valueLabel,
  addLabel,
  onSubmit,
}: {
  descLabel: string;
  descPlaceholder: string;
  qtyLabel: string;
  qtyStep: string;
  valueLabel: string;
  addLabel: string;
  onSubmit: (description: string, qty: number, value: number) => void;
}) {
  const [desc, setDesc] = useState("");
  const [qty, setQty] = useState("1");
  const [value, setValue] = useState("");

  function add() {
    if (!desc.trim()) return toast.error(`Enter ${descLabel.toLowerCase()}.`);
    const q = Number(qty);
    const v = Number(value);
    if (!(q > 0)) return toast.error("Quantity must be more than zero.");
    if (!(v > 0)) return toast.error("Enter an amount more than zero.");
    onSubmit(desc.trim(), q, v);
    setDesc("");
    setQty("1");
    setValue("");
  }

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={descLabel}>
          <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={descPlaceholder} />
        </Field>
        <Field label={qtyLabel}>
          <Input type="number" min={0} step={qtyStep} value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label={valueLabel}>
          <Input
            type="number"
            min={0}
            step="0.01"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="0.00"
          />
        </Field>
      </div>
      <Button type="button" size="sm" onClick={add}>
        {addLabel}
      </Button>
    </div>
  );
}

/** Section 1: catalogue search (own catalogue + marketplace) or manual entry. */
function ProductSection({
  products,
  onAdd,
}: {
  products: MarketplaceProduct[];
  onAdd: (li: QuoteLineItem) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [picked, setPicked] = useState<MarketplaceProduct | null>(null);
  const [desc, setDesc] = useState("");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort(),
    [products],
  );

  const results = useMemo(() => {
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length && !category) return [];
    return products
      .filter((p) => {
        if (category && p.category !== category) return false;
        const hay = `${p.name} ${p.category} ${p.unit} ${p.business_name}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 8);
  }, [products, query, category]);

  function pick(p: MarketplaceProduct) {
    setPicked(p);
    setDesc(p.name);
    setPrice(String(p.selling_price ?? ""));
    setQuery("");
  }

  function add() {
    const d = desc.trim();
    const q = Number(qty);
    const unitPrice = Number(price);
    if (!d) return toast.error("Enter a product description.");
    if (!(q > 0)) return toast.error("Quantity must be more than zero.");
    if (!(unitPrice >= 0) || price === "") return toast.error("Enter a unit price.");
    const src = picked && picked.name === d ? picked : undefined;
    onAdd({
      line_id: uid("LI"),
      description: d,
      qty: q,
      unit: src?.unit || "pc",
      rate: unitPrice,
      amount: r2(q * unitPrice),
      source_product_id: src?.product_id,
      source_business_id: src?.business_id,
      source_business_name: src?.business_name,
      customized: src ? unitPrice !== Number(src.selling_price) : undefined,
      meta: { section: "product" },
    });
    setPicked(null);
    setDesc("");
    setQty("1");
    setPrice("");
    toast.success("Product added.");
  }

  return (
    <div>
      <p className="mb-3 text-xs text-ink-muted">
        Search the catalogue to fill in a product, or type one in manually.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Product search">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
            <Input
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type product name, size or supplier…"
            />
          </div>
        </Field>
        <Field label="Category">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {results.length > 0 && (
        <div className="mb-3 flex flex-col gap-1 rounded-md border border-ink/10 p-1">
          {results.map((p) => (
            <button
              key={p.product_id}
              type="button"
              onClick={() => pick(p)}
              className="flex items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-leaf/50"
            >
              <span className="min-w-0">
                <span className="block truncate">{p.name}</span>
                <span className="block truncate text-xs text-ink-muted">
                  {p.business_name}
                  {p.category ? ` · ${p.category}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                {money(p.selling_price)}
                {p.unit ? ` / ${p.unit}` : ""}
              </span>
            </button>
          ))}
        </div>
      )}
      {(query.trim() || category) && results.length === 0 ? (
        <p className="mb-3 text-xs text-ink-muted">No catalogue match — enter it manually below.</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Description">
          <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. 50×50×3 SHS" />
        </Field>
        <Field label="Qty">
          <Input type="number" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="Unit price (KSh)">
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
        + Add product
      </Button>
    </div>
  );
}
