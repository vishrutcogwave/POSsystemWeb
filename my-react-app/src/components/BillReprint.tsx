import type { Dispatch, SetStateAction } from "react";
import type { ReprintForm } from "../utils/billReceipt";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  formData: ReprintForm;
  setFormData: Dispatch<SetStateAction<ReprintForm>>;
  onPrint: () => void;
  onDownload: () => void;
  previewLoading: boolean;
  previewError: string;
  printing: boolean;
  outlets: { id: string; label: string }[];
};

const fieldClass = "w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-[#0576B2] focus:outline-none disabled:bg-gray-100 disabled:text-gray-600";
const buttonClass = "rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50";

export default function BillReprint({ isOpen, onClose, formData, setFormData, onPrint, onDownload, previewLoading, previewError, printing, outlets }: Props) {
  if (!isOpen) return null;
  const update = (key: keyof ReprintForm, value: string | boolean) =>
    setFormData((previous) => ({ ...previous, [key]: value }));
  const details = [
    ["Outlet", outlets.find((item) => item.id === formData.outlet)?.label || "-"],
    ["Bill Date", formData.billDate || "-"],
    ["Bill No.", formData.billNo || "-"],
    ["Discount (Rs.)", Number(formData.discount || 0).toFixed(2)],
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-label="Bill reprint" className="flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <header className="flex items-center justify-between bg-[#0576B2] px-5 py-4 text-white">
          <div><p className="text-xs opacity-80">BILL REPRINT</p><h2 className="mt-1 text-lg font-bold">Bill #{formData.billNo}</h2></div>
          <button onClick={onClose} disabled={printing} aria-label="Close bill reprint" className="rounded-lg px-2 py-1 text-lg hover:bg-white/15">✕</button>
        </header>
        <div className="overflow-y-auto px-5 py-4">
          <fieldset disabled={previewLoading || printing}>
            <h3 className="border-b pb-2 text-sm font-semibold text-[#0576B2]">Bill Details</h3>
            <dl className="grid grid-cols-1 gap-x-5 gap-y-3 py-3 sm:grid-cols-2">
              {details.map(([label, value]) => <div key={label}>
                <dt className="mb-1 text-xs font-medium text-gray-600">{label}</dt>
                <dd className="rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm text-gray-700">{value}</dd>
              </div>)}
            </dl>
            <div className="mt-2 border-t pt-4">
              <label className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
                <input type="checkbox" checked={formData.guestGST} onChange={(e) => update("guestGST", e.target.checked)} className="h-4 w-4 accent-[#0576B2]" />
                Guest GST
              </label>
              <div className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
                {([
                  ["guestName", "Guest Name"], ["gstNo", "GST No"], ["stateCode", "State Code"],
                ] as const).map(([key, label]) => <label key={key} className="text-sm text-gray-700">
                  <span className="mb-1 block text-xs font-medium text-gray-600">{label}</span>
                  <input className={fieldClass} disabled={!formData.guestGST} value={formData[key]} onChange={(e) => update(key, e.target.value)} />
                </label>)}
                <label className="text-sm text-gray-700">
                  <span className="mb-1 block text-xs font-medium text-gray-600">Address</span>
                  <textarea rows={2} className={fieldClass} disabled={!formData.guestGST} value={formData.address} onChange={(e) => update("address", e.target.value)} />
                </label>
              </div>
            </div>
          </fieldset>
          {previewLoading && <p role="status" className="mt-3 text-sm text-gray-600">Loading receipt...</p>}
          {previewError && <p role="alert" className="mt-3 text-sm text-red-600">{previewError}</p>}
        </div>
        <footer className="flex flex-wrap gap-3 border-t bg-gray-50 p-4">
          <button onClick={onClose} disabled={printing} className={buttonClass}>Cancel</button>
          <button onClick={onDownload} disabled={previewLoading || printing} className={buttonClass}>Download PDF</button>
          <button onClick={onPrint} disabled={previewLoading || printing} className="rounded-lg bg-[#0576B2] px-5 py-2 text-sm font-medium text-white hover:bg-[#046498] disabled:opacity-50">Print</button>
        </footer>
      </div>
    </div>
  );
}
