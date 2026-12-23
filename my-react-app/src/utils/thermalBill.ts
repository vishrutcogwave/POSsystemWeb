import type { ReprintForm } from "./billReceipt";

export const THERMAL_COLUMNS = 42;
export const THERMAL_PAPER_MM = 80;
export type ThermalLine = { text: string; bold?: boolean };

const numeric = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : 0;
const money = (value: unknown) => numeric(value).toFixed(2);

function wrap(value: unknown, width = THERMAL_COLUMNS): string[] {
  const result: string[] = [];
  for (const paragraph of String(value ?? "").split(/\r?\n/)) {
    let current = "";
    for (const word of paragraph.trim().split(/\s+/).filter(Boolean)) {
      if (current && current.length + word.length + 1 > width) {
        result.push(current);
        current = "";
      }
      let rest = word;
      while (rest.length > width) {
        if (current) { result.push(current); current = ""; }
        result.push(rest.slice(0, width));
        rest = rest.slice(width);
      }
      current = current ? `${current} ${rest}` : rest;
    }
    result.push(current);
  }
  return result;
}

// Both the printer and the PDF use these same 42-column lines.
export function buildThermalBill(api: any, form: ReprintForm, company: any, outletName: string): ThermalLine[] {
  const cart = api?.cart || {};
  const tax = api?.tax || {};
  const lines: ThermalLine[] = [];
  const add = (text = "", bold = false) => lines.push({ text, ...(bold ? { bold } : {}) });
  const centered = (value: unknown, bold = false) => {
    if (value == null || value === "" || value === 0) return;
    for (const line of wrap(value)) add(line.padStart(Math.floor((THERMAL_COLUMNS + line.length) / 2)), bold);
  };
  const left = (value: unknown, bold = false) => wrap(value).forEach((line) => add(line, bold));
  const pair = (label: string, value: string, bold = false) => {
    if (label.length + value.length + 1 > THERMAL_COLUMNS) {
      left(label, bold);
      wrap(value).forEach((line) => add(line.padStart(THERMAL_COLUMNS), bold));
    } else add(label + " ".repeat(THERMAL_COLUMNS - label.length - value.length) + value, bold);
  };
  const rule = () => add("-".repeat(THERMAL_COLUMNS));

  centered(company?.company_Name || "Bill", true);
  centered(company?.address1);
  centered(company?.address2);
  if (company?.phone_number && String(company.phone_number) !== "0") centered(`Ph: ${company.phone_number}`);
  if (company?.tin_no) centered(`GSTIN: ${company.tin_no}`);
  rule();
  if (form.guestGST) {
    left(`Guest: ${form.guestName || "-"}`);
    left(`GSTIN: ${form.gstNo || "-"}`);
    left(`State: ${form.stateCode || "-"}`);
    left(`Address: ${form.address || "-"}`);
    rule();
  }
  pair(`Bill: ${form.billNo}`, `Outlet: ${cart.outletName || outletName || "-"}`);
  pair(`Date: ${form.billDate || "-"}`, `Time: ${form.billTime || "-"}`);
  pair(`Waiter: ${cart.waiterName || "-"}`, `Pax: ${cart.pax ?? "-"}`);
  rule();
  add("Item".padEnd(22) + "Qty".padStart(4) + "Rate".padStart(7) + "Amt".padStart(9), true);
  rule();

  const merged = new Map<string, { name: string; qty: number; rate: number; group: number }>();
  for (const item of Array.isArray(cart.food) ? cart.food : []) {
    const key = `${item.id}_${item.food}_${item.price}_${item.grpCode}`;
    const qty = numeric(item.qty || item.origQty);
    const existing = merged.get(key);
    if (existing) existing.qty += qty;
    else merged.set(key, { name: String(item.food || ""), qty, rate: numeric(item.price), group: numeric(item.grpCode) });
  }
  const itemLine = (item: { name: string; qty: number; rate: number }) => {
    const names = wrap(item.name, 22);
    const qty = String(item.qty);
    const rate = money(item.rate);
    const amount = money(item.qty * item.rate);
    if (qty.length > 4 || rate.length > 7 || amount.length > 9) {
      left(item.name);
      pair(`${qty} x ${rate}`, amount);
      return;
    }
    add(names[0].padEnd(22) + qty.padStart(4) + rate.padStart(7) + amount.padStart(9));
    names.slice(1).forEach((name) => add(name));
  };
  const taxes: any[] = Array.isArray(tax.taxList) ? tax.taxList : [];
  const items = [...merged.values()];
  if (String(cart.taxType || "groupedtax").toLowerCase() === "groupedtax") {
    for (const group of [...new Set(items.map((item) => item.group))].sort((a, b) => a - b)) {
      const groupItems = items.filter((item) => item.group === group);
      const groupTaxes = taxes.filter((t) => numeric(t.groupCode) === group);
      add();
      left(`*** ${groupTaxes[0]?.groupName || "OTHERS"} ***`, true);
      rule();
      groupItems.forEach(itemLine);
      rule();
      for (const t of groupTaxes) {
        const half = numeric(t.taxper) / 2;
        if (half || numeric(t.cgst)) pair(`CGST ${half}%`, money(t.cgst));
        if (half || numeric(t.sgst)) pair(`SGST ${half}%`, money(t.sgst));
        rule();
        const subtotal = groupItems.reduce((sum, item) => sum + item.qty * item.rate, 0) + numeric(t.cgst) + numeric(t.sgst);
        pair("Subtotal", money(subtotal), true);
      }
    }
  } else {
    items.forEach(itemLine);
    rule();
    for (const t of taxes) {
      const label = String(t.taxName || "Tax");
      const amount = label.toUpperCase().includes("CGST") ? tax.cgstAmt
        : label.toUpperCase().includes("SGST") ? tax.sgstAmt : t.taxAmount;
      if (numeric(amount) > 0) pair(label, money(amount));
    }
    rule();
  }
  if (numeric(tax.discount) > 0) {
    const label = tax.discountIn === "amt" ? "Discount (Rs.)" : tax.discountIn === "per" ? "Discount (%)" : "Discount";
    pair(label, `-${money(tax.discount)}`);
  }
  if (numeric(tax.roundOff)) pair("Round Off", money(tax.roundOff));
  pair("GRAND TOTAL", money(tax.grandTotal), true);
  return lines;
}

export function thermalBillCommands(lines: ThermalLine[]) {
  const boldOn = "\x1B\x45\x01";
  const boldOff = "\x1B\x45\x00";
  return "\x1B\x40" + lines.map((line) => (line.bold ? boldOn + line.text + boldOff : line.text) + "\n").join("")
    + "\n\n\n\x1D\x56\x41\x10";
}
