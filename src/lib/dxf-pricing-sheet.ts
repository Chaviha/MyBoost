/**
 * Reads a DXF cut pricing sheet (PricingRules layout) from .xlsx / .xls / .csv.
 * Self-contained: used by the DXF builder in the Quotations page.
 *
 * Columns: material · rangeIndex · thickness · pierceCost · cutRate · cutSpeed · description
 * cutRate is KSh per mm of cut path.
 */

export type DxfSheetRule = {
  material: string;
  thickness: number;
  pierceCost: number;
  /** KSh per mm of cut path (null when the sheet cell is empty). */
  cutRate: number | null;
  cutSpeed: number | null;
  description: string;
};

export type DxfSheetResult = {
  rules: DxfSheetRule[];
  skipped: number;
  missingCutRate: number;
  sheet: string;
};

type Key = "material" | "thickness" | "pierceCost" | "cutRate" | "cutSpeed" | "description";

const ALIASES: Record<string, Key> = {
  material: "material",
  thickness: "thickness",
  thicknessmm: "thickness",
  piercecost: "pierceCost",
  pierce: "pierceCost",
  cutrate: "cutRate",
  cutspeed: "cutSpeed",
  speed: "cutSpeed",
  description: "description",
  gas: "description",
  notes: "description",
};

const squash = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");

function num(v: unknown): number | null {
  if (v === "" || v == null) return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : null;
}

export async function readDxfPricingSheet(file: File): Promise<DxfSheetResult> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const isRules = (n: string) => squash(n) === "pricingrules";
  // PricingRules sheet first, then any other sheet with the right headers.
  const ordered = [...wb.SheetNames.filter(isRules), ...wb.SheetNames.filter((n) => !isRules(n))];

  for (const name of ordered) {
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], {
      header: 1,
      defval: "",
      raw: true,
    }) as unknown[][];
    const headerRow = grid.findIndex((r) => {
      const keys = r.map((c) => ALIASES[squash(c)]);
      return keys.includes("material") && keys.includes("thickness");
    });
    if (headerRow < 0) continue;

    const col: Partial<Record<Key, number>> = {};
    grid[headerRow].forEach((c, i) => {
      const k = ALIASES[squash(c)];
      if (k && col[k] === undefined) col[k] = i;
    });

    const rules: DxfSheetRule[] = [];
    let skipped = 0;
    let missingCutRate = 0;
    for (const r of grid.slice(headerRow + 1)) {
      if (r.every((c) => c === "" || c == null)) continue;
      const material = String(r[col.material!] ?? "").trim();
      const thickness = num(r[col.thickness!]);
      // Titles / notes rows (no material or no positive thickness) are ignored.
      if (!material || thickness == null || thickness <= 0) {
        skipped++;
        continue;
      }
      const cutRate = col.cutRate !== undefined ? num(r[col.cutRate]) : null;
      if (cutRate == null) missingCutRate++;
      rules.push({
        material,
        thickness,
        pierceCost: (col.pierceCost !== undefined ? num(r[col.pierceCost]) : null) ?? 0,
        cutRate,
        cutSpeed: col.cutSpeed !== undefined ? num(r[col.cutSpeed]) : null,
        description: col.description !== undefined ? String(r[col.description] ?? "").trim() : "",
      });
    }
    if (rules.length) return { rules, skipped, missingCutRate, sheet: name };
  }
  throw new Error(
    "No pricing rows found. Sheet \"PricingRules\" needs columns: material, rangeIndex, thickness, pierceCost, cutRate, cutSpeed, description.",
  );
}
