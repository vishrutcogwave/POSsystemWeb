import { useEffect, useState } from "react";
import Header from "../components/Header";
import BillReprint from "../components/BillReprint";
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
// import { reprintBill } from "../api/services/printer";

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
    setFormData((prev) => ({
      ...prev,
      billNo: row.ksmBillNo,
      billDate: row.kbsValidDate?.split("T")[0],
      billTime: row.kbsValidDate?.split("T")[1],

      discount: row.kbsDiscount || 0,
      outlet: row.oltCode?.toString(), // ✅ FIXED (important)
    }));

    setIsOpen(true);
  };

  const handlePrint = async () => {
    try {
      const payload: any = {
        billno: Number(formData.billNo),
        oltcode: formData.outlet,
        branchcode: localStorage.getItem("branch"),
      };

      // ✅ Validate GST fields only when Guest GST is selected
      if (formData.guestGST) {
        if (!formData.guestName?.trim()) {
          toast.error("Please enter Guest Name.");
          return;
        }

        if (!formData.address?.trim()) {
          toast.error("Please enter Address.");
          return;
        }

        if (!formData.gstNo?.trim()) {
          toast.error("Please enter GST Number.");
          return;
        }

        if (
          formData.stateCode === "" ||
          formData.stateCode === null ||
          formData.stateCode === undefined ||
          isNaN(Number(formData.stateCode))
        ) {
          toast.error("Please enter a valid State Code.");
          return;
        }

        if (!formData.gstNo.trim()) {
          toast.error("Please enter a valid GST Number.");
          return;
        }

        // ✅ Add GST fields only after validation passes
        payload.guestName = formData.guestName.trim();
        payload.address = formData.address.trim();
        payload.gstNo = formData.gstNo.trim().toUpperCase();
        payload.stateCode = Number(formData.stateCode);
      }

      console.log("FINAL PAYLOAD:", payload);

      // ✅ Get bill details
      const res = await getReprintBill(payload);
      console.log("Reprint response:", res);

      // ✅ Print bill
      if(printerForm.wayofPrinting === "Online"){
      const printRes = await reprintBill(
        res,
        formData,
        _companyInfo,
        res.ipAddress,
      );
         console.log("printRes", printRes);
    }

   
      setFormData({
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
      setIsOpen(false);
    } catch (error) {
      console.error("Print Error:", error);
      toast.error("Failed to print bill.");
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
        onClose={() => {
          setIsOpen(false);
          setFormData({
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
        }}
        formData={formData}
        setFormData={setFormData}
        onPrint={handlePrint}
        outlets={outlets}
      />
    </div>
  );
}
