import { useEffect, useRef, useState } from "react";
import Header from "../components/Header";
import BillReprint from "../components/BillReprint";
import BillPrintPreview from "../components/BillPrintPreview";
import {
  getFilteredBillDetails,
  getReprintBill,
  getCompanyInfo,
  getOutletList,
  getPrinterType,
} from "../api/services/products.service";
import BillReprintAdvancedTable from "../components/BillReprintTable";
import { reprintBill } from "../api/services/printer";
import toast from "react-hot-toast";
import { useAppContext } from "../context/AppContext";
import { buildBillReceipt, downloadBillPdf, type ReprintForm } from "../utils/billReceipt";

function getBillTime(row: any): string {
  const parseTime = (value: unknown): string => {
    if (value == null) return "";
    const text = String(value).trim();
    const time = text.includes("T") ? text.split("T")[1] : text;
    const colon = time.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (colon) return `${colon[1].padStart(2, "0")}:${colon[2]}:${colon[3] || "00"}`;
    const compact = time.match(/^(\d{2})(\d{2})(\d{2})?$/);
    return compact ? `${compact[1]}:${compact[2]}:${compact[3] || "00"}` : "";
  };
  return parseTime(row.ksmBillTime) ||
    (String(row.kbsSetteleDate || "").includes("T") ? parseTime(row.kbsSetteleDate) : "") ||
    (String(row.ksmBillDate || "").includes("T") ? parseTime(row.ksmBillDate) : "");
}

export default function BillReprintReport() {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [_companyInfo, setCompanyInfo] = useState<any>(null);
  const [data, setData] = useState<any[]>([]);
  const { appData } = useAppContext();
  // ✅ OUTLETS STATE (same as ItemSales)
  const [outlets, setOutlets] = useState<{ id: string; label: string }[]>([]);

  const today = new Date().toISOString().split("T")[0];
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [outlet, setOutlet] = useState("");
  const [printerForm, setPrinterForm] = useState({
    wayofPrinting: "Online",
    printingStatus: false,
  });
  const [formData, setFormData] = useState({
    outlet: "",
    billDate: "",
    billTime: "",
    billNo: "",
    discount: 0,
    guestName: "",
    address: "",
    gstNo: "",
    stateCode: "",
    guestGST: false,
  });
  const [preview, setPreview] = useState<{ key: string; data: any } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [printing, setPrinting] = useState(false);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const previewKey = JSON.stringify(formData);

  const validateGuest = (form: ReprintForm) => {
    if (!form.guestGST) return "";
    if (!form.guestName.trim()) return "Please enter Guest Name.";
    if (!form.address.trim()) return "Please enter Address.";
    if (!form.gstNo.trim()) return "Please enter GST Number.";
    if (!/^\d+$/.test(form.stateCode.trim())) return "Please enter a valid State Code.";
    return "";
  };

  const requestId = useRef(0);

  // Fetch receipt data only. This function never sends a print job.
  const loadReceipt = async () => {
    const validation = validateGuest(formData);
    if (validation) { toast.error(validation); return null; }
    const id = ++requestId.current;
    setPreviewLoading(true);
    setPreviewError("");
    try {
      const response = await getReprintBill({
        billno: Number(formData.billNo),
        oltcode: formData.outlet,
        branchcode: localStorage.getItem("branch") || "",
        ...(formData.guestGST ? {
          guestName: formData.guestName.trim(), address: formData.address.trim(),
          gstNo: formData.gstNo.trim().toUpperCase(), stateCode: Number(formData.stateCode),
        } : {}),
      });
      if (id !== requestId.current) return null;
      if (!Array.isArray(response?.cart?.food) || response.cart.food.length === 0 ||
        response?.tax?.grandTotal == null) {
        throw new Error("The reprint service returned an empty bill. Please verify the bill number, outlet and branch with the POS administrator.");
      }
      setPreview({ key: previewKey, data: response });
      return response;
    } catch (error) {
      console.error("Receipt request failed:", error);
      if (id === requestId.current) setPreviewError(error instanceof Error && error.message.startsWith("The server returned")
        ? error.message : "Unable to load the receipt. Try again.");
      return null;
    } finally {
      if (id === requestId.current) setPreviewLoading(false);
    }
  };

  const currentPreview = preview?.key === previewKey ? preview.data : null;
  const receipt = currentPreview ? buildBillReceipt(currentPreview, formData, _companyInfo,
    outlets.find((item) => item.id === formData.outlet)?.label || "") : null;

  const fetchCompany = async () => {
    try {
      const branch = localStorage.getItem("branch") || "";
      const data = await getCompanyInfo(branch);

      console.log("Company Info:", data);
      setCompanyInfo(data);
    } catch (err) {
      console.error("Company fetch failed", err);
    }
  };

  const fetchOutletData = async () => {
    try {
      const branchcode = localStorage.getItem("branch") || "";

      const response = await getOutletList(branchcode);

      const formattedOutlets = (response.data || []).map((outlet: any) => ({
        id: outlet.oltCode.toString(),
        label: outlet.oltName.trim(),
      }));

      setOutlets(formattedOutlets);

      // Select the first outlet initially
      if (formattedOutlets.length > 0) {
        setOutlet(formattedOutlets[0].id);
      }
    } catch (error) {
      console.error("Error fetching outlets:", error);
      setOutlets([]);
    }
  };
  // ✅ FETCH BILLS
  const fetchBills = async () => {
    try {
      setLoading(true);

      const outletId = outlet;
      if (!outletId) return;
      const branchCode = localStorage.getItem("branch") || "";
      const res = await getFilteredBillDetails({
        fromDate,
        toDate,
        branchCode,
        outlet: outletId,
      });

      console.log("API RESPONSE:", res);

      setData(res || []);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };
  const fetchPrinterSettings = async () => {
    try {
      const branchCode =
        appData?.user?.branch_code || localStorage.getItem("branch") || "";

      if (!branchCode) {
        console.warn("Branch code not found");
        return;
      }

      const res = await getPrinterType(branchCode);

      console.log("Printer Settings API:", res);

      if (res?.success && res?.data) {
        setPrinterForm({
          wayofPrinting: res.data.wayofPrinting || "Online",
          printingStatus: res.data.printingStatus === true,
        });
      }
    } catch (error) {
      console.error("Failed to fetch printer settings:", error);
    }
  };

  // ✅ LOAD OUTLETS FIRST
  useEffect(() => {
    fetchOutletData();
    fetchCompany();
    fetchPrinterSettings();
  }, []);

  // ✅ LOAD DATA AFTER OUTLETS + FILTERS
  useEffect(() => {
    if (outlets.length > 0) {
      fetchBills();
    }
  }, [fromDate, toDate, outlet, outlets]);

  // ✅ REPRINT CLICK
  const handleReprintClick = (row: any) => {
    // The report displays the settlement date. kbsValidDate can be the
    // current business date, which may refer to a different bill.
    const billDateTime = row.ksmBillDate || row.kbsSetteleDate || row.kbsValidDate || "";
    setFormData((prev) => ({
      ...prev,
      billNo: String(row.ksmBillNo ?? ""),
      billDate: String(billDateTime).split("T")[0] || "",
      billTime: getBillTime(row),

      discount: row.kbsDiscount || 0,
      outlet: row.oltCode?.toString(), // ✅ FIXED (important)
    }));

    setIsOpen(true);
  };

  const closeReprint = () => {
    requestId.current++;
    setPreviewLoading(false);
    setPrintPreviewOpen(false);
    setIsOpen(false);
    setPreview(null);
    setPreviewError("");
    setFormData({
      outlet: "", billDate: "", billTime: "", billNo: "", discount: 0,
      guestName: "", address: "", gstNo: "", stateCode: "", guestGST: false,
    });
  };

  const openPrintPreview = async () => {
    if (previewLoading) return;
    const response = await loadReceipt();
    if (response) setPrintPreviewOpen(true);
  };

  const downloadFromForm = async () => {
    if (previewLoading) return;
    const response = await loadReceipt();
    if (!response) return;
    try {
      downloadBillPdf(buildBillReceipt(response, formData, _companyInfo,
        outlets.find((item) => item.id === formData.outlet)?.label || ""));
    } catch (error) {
      console.error("PDF download failed:", error);
      toast.error("Failed to download PDF.");
    }
  };

  const handlePrint = async () => {
    const validation = validateGuest(formData);
    if (validation) { toast.error(validation); return; }
    if (!printPreviewOpen || !currentPreview || !receipt || printing) return;
    if (printerForm.wayofPrinting !== "Online") {
      toast.error("Printing is unavailable for the configured printer mode.");
      return;
    }
    setPrinting(true);
    try {
      const result = await reprintBill(currentPreview, formData, _companyInfo, currentPreview.ipAddress, receipt.lines);
      if (!result.success) {
        toast.error(result.message || "Failed to print bill.");
        return;
      }
      toast.success("Bill sent to printer.");
      closeReprint();
    } catch (error) {
      console.error("Print error:", error);
      toast.error("Failed to print bill.");
    } finally {
      setPrinting(false);
    }
  };

  const handleDownload = () => {
    if (!receipt) return;
    try {
      downloadBillPdf(receipt);
    } catch (error) {
      console.error("PDF download failed:", error);
      toast.error("Failed to download PDF.");
    }
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <Header showNeworderButton={false} />

      <div className="flex-1 overflow-auto">
        {loading ? (
          <p className="text-center mt-10">Loading...</p>
        ) : (
          <BillReprintAdvancedTable
            title="Bill Reprint Report"
            data={data}
            outlets={outlets} // ✅ SAME AS ITEM SALES
            fromDate={fromDate}
            toDate={toDate}
            outlet={outlet}
            setFromDate={setFromDate}
            setToDate={setToDate}
            setOutlet={setOutlet}
            onReprint={handleReprintClick}
          />
        )}
      </div>

      <BillReprint
        isOpen={isOpen}
        onClose={closeReprint}
        onDownload={downloadFromForm}
        previewLoading={previewLoading}
        previewError={previewError}
        printing={printing}
        formData={formData}
        setFormData={setFormData}
        onPrint={openPrintPreview}
        outlets={outlets}
      />
      {printPreviewOpen && receipt && (
        <BillPrintPreview
          receipt={receipt}
          printing={printing}
          onBack={() => setPrintPreviewOpen(false)}
          onConfirm={handlePrint}
          onDownload={handleDownload}
        />
      )}
    </div>
  );
}
