import { jsPDF } from "jspdf";
import { buildThermalBill, THERMAL_PAPER_MM, type ThermalLine } from "./thermalBill";

export type ReprintForm = {
  outlet: string;
  billDate: string;
  billTime: string;
  billNo: string;
  discount: number;
  guestName: string;
  address: string;
  gstNo: string;
  stateCode: string;
  guestGST: boolean;
};

export function buildBillReceipt(api: any, form: ReprintForm, company: any, outletName: string) {
  const apiTime = String(api?.billTime ?? "").match(/(?:^|T)(\d{2}:\d{2}(?::\d{2})?)/)?.[1];
  const receiptForm = apiTime ? { ...form, billTime: apiTime } : form;
  return { form: receiptForm, lines: buildThermalBill(api, receiptForm, company, outletName) };
}

export type BillReceipt = ReturnType<typeof buildBillReceipt>;

const LINE_HEIGHT_MM = 3.4;
const MARGIN_MM = 4.5;
const MAX_LINES_PER_PAGE = 76;

function addRasterPage(doc: jsPDF, lines: ThermalLine[], height: number) {
  // Browser fonts cover characters outside the built-in PDF fonts.
  const scale = 300 / 25.4;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(THERMAL_PAPER_MM * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to render receipt PDF.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  lines.forEach((line, index) => {
    const size = 8 * 25.4 / 72 * scale;
    ctx.font = `${line.bold ? "bold " : ""}${size}px monospace`;
    ctx.fillText(line.text, MARGIN_MM * scale, (5.5 + index * LINE_HEIGHT_MM) * scale,
      (THERMAL_PAPER_MM - 2 * MARGIN_MM) * scale);
  });
  doc.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, THERMAL_PAPER_MM, height);
}

export function downloadBillPdf(receipt: BillReceipt) {
  const pages: ThermalLine[][] = [];
  for (let i = 0; i < receipt.lines.length; i += MAX_LINES_PER_PAGE) {
    pages.push(receipt.lines.slice(i, i + MAX_LINES_PER_PAGE));
  }
  if (!pages.length) throw new Error("Receipt is empty.");
  const pageHeight = (lines: ThermalLine[]) => Math.max(25, 8 + lines.length * LINE_HEIGHT_MM);
  const firstHeight = pageHeight(pages[0]);
  const doc = new jsPDF({
    unit: "mm", format: [THERMAL_PAPER_MM, firstHeight],
    orientation: firstHeight >= THERMAL_PAPER_MM ? "portrait" : "landscape",
    compress: true,
  });
  pages.forEach((lines, index) => {
    const height = pageHeight(lines);
    if (index) doc.addPage([THERMAL_PAPER_MM, height], height >= THERMAL_PAPER_MM ? "portrait" : "landscape");
    if (lines.some((line) => /[^\x20-\x7E]/.test(line.text))) {
      addRasterPage(doc, lines, height);
      return;
    }
    doc.setFontSize(8);
    lines.forEach((line, lineIndex) => {
      doc.setFont("courier", line.bold ? "bold" : "normal");
      doc.text(line.text, MARGIN_MM, 5.5 + lineIndex * LINE_HEIGHT_MM);
    });
  });
  doc.save(`Bill_${receipt.form.billNo.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`);
}
