import type { BillReceipt } from "../utils/billReceipt";

type Props = {
  receipt: BillReceipt;
  printing: boolean;
  onBack: () => void;
  onConfirm: () => void;
  onDownload: () => void;
};

const secondary = "flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50";

export default function BillPrintPreview({ receipt, printing, onBack, onConfirm, onDownload }: Props) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-label="Print preview" className="flex max-h-[95vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <header className="flex items-center justify-between bg-[#0576B2] px-5 py-4 text-white">
          <div><p className="text-xs opacity-80">PRINT PREVIEW</p><h2 className="mt-1 text-lg font-bold">Bill #{receipt.form.billNo}</h2></div>
          <button onClick={onBack} disabled={printing} aria-label="Close print preview" className="rounded-lg px-2 py-1 text-lg hover:bg-white/15">✕</button>
        </header>
        <div className="overflow-y-auto bg-gray-100 p-3 sm:p-5">
          <div className="mx-auto w-full max-w-[80mm] border border-gray-200 bg-white px-3 py-4 font-mono text-[10px] leading-[1.45] text-black shadow-sm sm:text-[11px]" aria-label="Thermal receipt">
            {receipt.lines.map((line, index) => (
              <div key={index} className={`whitespace-pre ${line.bold ? "font-bold" : ""}`}>{line.text || "\u00a0"}</div>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-gray-500">80 mm receipt · 42 columns</p>
        </div>
        <footer className="flex flex-wrap gap-3 border-t bg-gray-50 p-4">
          <button onClick={onBack} disabled={printing} className={secondary}>Back</button>
          <button onClick={onDownload} disabled={printing} className={secondary}>Download PDF</button>
          <button onClick={onConfirm} disabled={printing} className="flex-1 rounded-lg bg-[#0576B2] px-4 py-2 text-sm font-medium text-white hover:bg-[#046498] disabled:opacity-50">{printing ? "Printing..." : "Print"}</button>
        </footer>
      </div>
    </div>
  );
}
