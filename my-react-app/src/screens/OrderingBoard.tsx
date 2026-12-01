import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import CategorySidebar from "../components/CategorySidebar";
import FoodCard from "../components/FoodCard";
import CartPanel from "../components/CartPanel";
import TableSessionModal from "../components/TableSessionModal";
import KotModal from "../components/KotModal";
import { MobileCartButton } from "../components/MobileCartButton";
import Loader from "../components/Loader";

import { type Category, type CartItem } from "../utils";
import {
  createOrder,
  getBill,
  getBillGenerationSettings,
  getCompanyInfo,
  getDiscountModeMaster,
  getItemGroupList,
  getItemWiseAddOnDetailsList,
  getKotConfiguration,
  getKOTSplitBillDetails,
  getNCKOT,
  getOldCart,
  getOpenDayDetails,
  getPaymentModeMaster,
  getPrinterType,
  getSpecialInfo,
  getSubTables,
  getTableListForRoomService,
  getTaxSettings,
  getUnbillDetails,
  postBill,
  postKotToNcKot,
  saveSplitBillDetails,
  settleBill,
  validateDay,
  // validateDay,
} from "../api/services/products.service";
import { useItems } from "../context/ItemContext";
import InstructionModal from "../components/InstructionModal";
import { useActiveOLT } from "../context/ActiveOLTContext";
import toast from "react-hot-toast";
// import { printBill, printKOT } from "../api/services/printer";
import InvoicePopup from "../components/InvoicePopup";
import PaymentModalForFastFood from "../components/PaymentModalForFastFood";
import PaymentModal from "../components/PaymentModal";
import { useAppContext } from "../context/AppContext";
import AlertPopup from "../components/AlertPopup";
import {
  newprintBill,
  printBill,
  printKOT,
  printSplitBill,
} from "../api/services/printer";
import SplitBillModal from "./SplitBillModal";

/* ---------------- TYPES ---------------- */
type Bill = {
  id: number;
  pax: number;
  waiter: string;
  items: CartItem[];
};

function OrderingBoard() {
  const location = useLocation();
  const navigate = useNavigate();
  const [groups, setGroups] = useState<any[]>([]);
  const [discountModes, setdiscountModes] = useState<any[]>([]);
  const { items, masterItems, loading, setActiveGroup, activeGroup } =
    useItems(); // Items from context
  console.log("items", items);
  const [oldCartData, setOldCartData] = useState<any[]>([]);
  const [openPayment, setOpenPayment] = useState(false);
  const [openUnsettledPayment, setOpenUnsettledPayment] = useState(false);
  const [unbillData, setUnbillData] = useState<any>(null);
  const barcodeBuffer = useRef("");
  const lastBarcodeTime = useRef(0);
  const [openAddonModal, setOpenAddonModal] = useState(false);

  const [addonItems, setAddonItems] = useState<any[]>([]);

  const [selectedFood, setSelectedFood] = useState<any>(null);
  const [printerSettings, setPrinterSettings] = useState<{
    wayofPrinting: string;
    printingStatus: boolean;
    branch_code: string;
  }>({
    wayofPrinting: "Online",
    printingStatus: false, // Default: printing allowed
    branch_code: "",
  });
  const [KotConfigs, setKotConfigs] = useState([]);

  const fetchKotConfiguration = async () => {
    try {
      const branchCode = appData?.user?.branch_code;

      if (!branchCode) return;

      const res = await getKotConfiguration(branchCode);

      if (res?.success) {
        setKotConfigs(res.data || []);
        console.log(res.data, "kotconfigdata");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchPrinterType = async () => {
    try {
      const branchCode =
        appData?.user?.branch_code || localStorage.getItem("branch") || "";

      if (!branchCode) {
        console.warn("Branch code not found. Default printing enabled.");
        return;
      }

      const res = await getPrinterType(branchCode);

      console.log("Printer Type Response:", res);

      if (res?.success && res?.data) {
        setPrinterSettings(res.data);
      } else {
        console.warn("Printer settings not found. Default printing enabled.");
      }
    } catch (error) {
      console.error(
        "Failed to fetch printer settings. Default printing enabled:",
        error,
      );
    }
  };
  const [selectedAddons, setSelectedAddons] = useState<any[]>([]);
  const [openSplitBill, setOpenSplitBill] = useState(false);
  const [splitBillData, setSplitBillData] = useState<any[]>([]);
  const [billGenerationSettings, setBillGenerationSettings] = useState({
    billingType: "",
    subBillingType: "",
  });
  const [roomServiceList, setRoomServiceList] = useState<any[]>([]);

  const fetchRoomServiceList = async () => {
    try {
      const branchCode = appData?.user?.branch_code || "";
      const oltCode = JSON.parse(
        localStorage.getItem("roomserviceoldcode") || "",
      ); // or appData?.user?.oltcode

      const res = await getTableListForRoomService(oltCode, branchCode);

      // Store response.data
      setRoomServiceList(res || []);
    } catch (error) {
      console.error(error);
      // toast.error("Failed to fetch room service list");
    } finally {
    }
  };
  const fetchBillGenerationSettings = async () => {
    try {
      const branch = localStorage.getItem("branch") || "";

      const res = await getBillGenerationSettings(branch);

      console.log("Bill Generation Settings:", res);

      if (res?.success && res?.data?.length > 0) {
        setBillGenerationSettings({
          billingType: res.data[0].billingType,
          subBillingType: res.data[0].subBillingType,
        });
      }
    } catch (err) {
      console.error("Failed to fetch Bill Generation Settings", err);
    }
  };

  const handleUnsettledSubTable = async (item: any) => {
    console.log("itemmmmmmm", item);

    try {
      const branch = localStorage.getItem("branch") || "";
      const outlet = localStorage.getItem("activeOltCode") || "";
      const table = tableData.tableNumber || "";

      const res = await getUnbillDetails(item.billNo, table, outlet, branch);

      console.log("Unsettled bill:", res);

      setUnbillData(res);
      setOpenUnsettledPayment(true); // ✅ OPEN MODAL
      setOpenKOTModal(false);
    } catch (err) {
      console.error("Unsettled fetch failed", err);
    }
  };

  const tableData =
    (location.state as {
      tableNumber?: string;
      status?: "Available" | "Occupied" | "Unsettled";
      kotStatus: string;
      fastFood?: boolean;
      waiter?: string;
      waiterName?: string;
      isBillButton?: boolean;
      pax?: number;
      isDirectBill?: boolean;
      isDirectKOTandBill?: boolean;
      isDirectPaxandStw?: boolean;
      guestName: string;
      guestCode: string;
      checkinNo: string;
      planId: string;
    }) || {};

  const directbill = tableData.isDirectKOTandBill ?? false;
  const dontopenkotmodel = tableData.isDirectPaxandStw ?? false;
  const IsDirectBill = tableData.isDirectBill ?? false;
  console.log("isBillButton", tableData.isBillButton);
  // const isBillButton = tableData.isBillButton || false;
  console.log();

  console.log(directbill, dontopenkotmodel, "tableData");
  useEffect(() => {
    if (tableData.fastFood) {
      const newSession = {
        pax: tableData.pax || 1,
        waiterCode: String(tableData.waiter || 1),
        waiterName: tableData.waiterName || "Counter",
      };

      setSession(newSession);
      setSelectedSubTable("A");

      // ✅ SAVE SESSION
      localStorage.setItem("fastfood_session", JSON.stringify(newSession));
    }
  }, [tableData]);

  /* ---------------- CATEGORY STATE ---------------- */
  const [hasNewCartItem, setHasNewCartItem] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [openNcModal, setOpenNcModal] = useState(false);
  const [selectedNcCode, setSelectedNcCode] = useState<number | null>(null);
  const [instructions, setInstructions] = useState<any[]>([]);
  const [ncRemarks, setNcRemarks] = useState("");
  const [ncReasons, setNcReasons] = useState<any[]>([]);
  const [subTables, setSubTables] = useState<any[]>([]);
  const [pastItems, setPastItems] = useState<CartItem[]>([]);
  const [selectedSubTable, setSelectedSubTable] = useState<string>("");
  const selectedSubTableData = subTables.find(
    (item: any) =>
      item.subTable?.trim().toUpperCase() ===
      selectedSubTable?.trim().toUpperCase(),
  );

  const showBillButton =
    selectedSubTableData?.tableStatus === "Occupied" && !hasNewCartItem;
  const [kot, setKot] = useState<Bill[]>([]);
  const [activeBillId, setActiveBillId] = useState<number | null>(null);
  const [openSessionModal, setOpenSessionModal] = useState(false);
  const [openKOTModal, setOpenKOTModal] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [kotLoading, setKotLoading] = useState(false);
  const [activeCategory, setActiveCategory] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryLoading, setCategoryLoading] = useState(true);
  const [instructionItemId, setInstructionItemId] = useState<number | null>(
    null,
  );
  const [totalAmount, setTotalAmount] = useState(0);
  const [openDayDetails, setOpenDayDetails] = useState<any>(null);
  const [taxSettings, setTaxSettings] = useState<any>(null);
  const [selectedVoidItems, setSelectedVoidItems] = useState<CartItem[]>([]);
  const [openInstructionModal, setOpenInstructionModal] = useState(false);
  const [session, setSession] = useState<{
    pax: number;
    waiterCode: string;
    waiterName: string;
  } | null>(null);
  const [billData, setBillData] = useState<any>(null);
  const [showInvoice, setShowInvoice] = useState(false);
  const { activeOltName } = useActiveOLT(); // ✅ use context
  const [_companyInfo, setCompanyInfo] = useState<any>(null);
  const [paymentModes, setPaymentModes] = useState<any[]>([]);
  const [showDiscount, setShowDiscount] = useState(false);
  const [discountType, setDiscountType] = useState("");
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [discountValue, setDiscountValue] = useState("");
  const [discountMode, setDiscountMode] = useState<"amt" | "per">("amt");
  const [dayDetails, setdayDetails] = useState<any>({});
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertMsg, setAlertMsg] = useState("");
  const [alertType, setAlertType] = useState<"success" | "error">("error");
  const { appData } = useAppContext();
  console.log("appData", appData);

  const fetchdayDeatilsData = async () => {
    try {
      const data = await getOpenDayDetails(
        appData?.user?.userCode,
        appData?.user?.branch_code,
      );
      setdayDetails(data);
    } catch (err) {
      console.error(err);
    }
  };
  const fetchPaymentModes = async () => {
    try {
      const branch = localStorage.getItem("branch") || "";
      const data = await getPaymentModeMaster(branch);

      console.log("Payment Modes:", data);

      setPaymentModes(data || []);
    } catch (err) {
      console.error("Failed to fetch payment modes", err);
    }
  };
  const fetchGroups = async () => {
    try {
      const branch = localStorage.getItem("branch") || "";
      const data = await getItemGroupList(branch);

      setGroups(data);
    } catch (err) {
      console.error("Group fetch failed", err);
    }
  };
  const fetchDiscountTypes = async () => {
    try {
      const branch = localStorage.getItem("branch") || "";
      const data = await getDiscountModeMaster(branch);

      setdiscountModes(data);
    } catch (err) {
      console.error("Group fetch failed", err);
    }
  };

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
  const fetchTaxSettings = async () => {
    try {
      const branch = localStorage.getItem("branch") || "";
      const data = await getTaxSettings(branch);

      console.log("Tax Settings:", data);
      setTaxSettings(data);
    } catch (err) {
      console.error("Tax fetch failed", err);
    }
  };

  const fetchInstructions = async () => {
    try {
      const data = await getSpecialInfo();
      console.log("spdata", data);

      setInstructions(data || []);
    } catch (err) {
      console.error("Failed to fetch special instructions", err);
    }
  };
  const fetchNcReasons = async () => {
    try {
      const data = await getNCKOT(appData?.user?.branch_code);
      setNcReasons(data || []);
    } catch (err) {
      console.error("Failed to fetch NC reasons", err);
    }
  };
  const fetchOpenDayDetails = async () => {
    try {
      const res = await getOpenDayDetails(
        appData?.user?.userCode || 0,
        appData?.user?.branch_code || "",
      );

      console.log("Open Day Details:", res);
      setOpenDayDetails(res);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    void fetchTaxSettings();
    void fetchGroups();
    void fetchNcReasons();
    void fetchInstructions();
    void fetchCompany();
    void fetchPaymentModes();
    void fetchDiscountTypes();
    void fetchdayDeatilsData();
    void fetchBillGenerationSettings();
    void fetchRoomServiceList();
    void fetchOpenDayDetails();
    void fetchPrinterType();
    void fetchKotConfiguration();
  }, []);

  const fetchSubTables = async () => {
    try {
      setKotLoading(true);
      const outlet = localStorage.getItem("activeOltCode") || "";
      const table = tableData.tableNumber || "";

      const data = await getSubTables(
        outlet,
        table,
        appData?.user?.branch_code,
      );

      if (!data || data.length === 0) {
        setSubTables(data);
      } else {
        setSubTables(data);
      }
    } catch (err) {
      console.error("Failed to load subtables", err);
    } finally {
      setKotLoading(false);
    }
  };
  const fetchOldCart = async (sub: string) => {
    try {
      setKotLoading(true);

      const outlet = localStorage.getItem("activeOltCode") || "";
      const table = tableData.tableNumber || "";

      const data = await getOldCart(
        table,
        outlet,
        sub,
        appData?.user?.branch_code,
      );
      console.log("oldcart", data);

      setOldCartData(data);

      if (!data || data.length === 0) return;

      // session info from first order
      const first = data[0];

      setSession({
        pax: first.pax,
        waiterCode: String(first.waiter),
        waiterName: first.waiterName,
      });

      // ✅ combine all food items from all KOTs
      // if (!items.length) return;

      const allFoods = data.flatMap((order: any) => order.food);

      const mappedFoods = allFoods.map((f: any) => {
        let foundCategory: any = null;

        for (const cat of items) {
          const foundItem = cat.items.find(
            (i: any) => i.itemCode === f.itemCode,
          );

          if (foundItem) {
            foundCategory = cat;
            break;
          }
        }

        return {
          ...f,
          category: foundCategory?.catCode || 0,
          grpCode: Number(foundCategory?.grpCode || 0),
          itemDiscountAllowed: f.itemDiscountAllowed ?? true,
        };
      });

      const grouped = new Map();

      mappedFoods.forEach((f: any) => {
        if (grouped.has(f.itemCode)) {
          grouped.get(f.itemCode).qty += f.qty;
        } else {
          grouped.set(f.itemCode, {
            id: f.itemCode,
            name: f.food.trim(),
            price: f.price,
            qty: f.qty,
            category: f.category, // ✅ FIXED
            grpCode: f.grpCode, // ✅ FIXED
            itemDiscountAllowed: f.itemDiscountAllowed,
          });
        }
      });
      const oldItems = Array.from(grouped.values());

      setPastItems(oldItems);

      console.log("All old items:", oldItems);
    } catch (err) {
      console.error("Failed to fetch old cart", err);
    } finally {
      setKotLoading(false);
    }
  };
  const totalRequestId = useRef(0);

  const fetchTotalAmount = async (currentCart: any[]) => {
    const requestId = ++totalRequestId.current;
    if (!session || currentCart.length === 0) {
      setTotalAmount(0);
      return;
    }

    try {
      const payload = buildBillPayload(currentCart);

      if (!payload) return;

      const res = await getBill(payload);

      // Ignore old API response
      if (requestId !== totalRequestId.current) return;

      setTotalAmount(Number(res?.grandTotal || 0));
    } catch (err) {
      console.error("Failed to calculate total:", err);
    }
  };
  useEffect(() => {
    fetchTotalAmount(cart);
  }, [cart]);
  const ALPHABETS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  const getNextSubTable = (list: any[]) => {
    if (!list || list.length === 0) return "A";

    // ✅ Ignore Available subtables
    const subTables = list
      .filter((item) => item.tableStatus !== "Available") // 🔥 FIX
      .map((item) => (item?.subTable || "").trim().toUpperCase())
      .filter((s) => /^[A-Z]$/.test(s));

    if (subTables.length === 0) return "A";

    // ✅ Sort
    subTables.sort((a, b) => a.localeCompare(b));

    const last = subTables[subTables.length - 1];
    const index = ALPHABETS.indexOf(last);

    // ✅ Edge case (Z)
    if (index === -1 || index === ALPHABETS.length - 1) {
      return last; // or "A"
    }

    return ALPHABETS[index + 1];
  };
  useEffect(() => {
    if (!items.length) {
      setCategories([]);
      return;
    }

    // Existing categories
    const mapped: Category[] = items.map((cat: any) => ({
      id: cat.catCode,
      name: cat.catName.trim(),
      image: cat.catthumb || "",
    }));

    // Create "All" category

    // Insert All at first
    setCategories([
      {
        id: 0,
        name: "All",
        image: "",
      },
      ...mapped,
    ]);

    // Save active category
    setActiveCategory(0);

    setCategoryLoading(false);
  }, [items]);

  /* ---------------- BILL STATES ---------------- */

  /* ---------------- MODAL CONTROL ---------------- */
  useEffect(() => {
    if (tableData.fastFood) return; // 🔥 SKIP EVERYTHING

    if (tableData.status === "Available") {
      setOpenSessionModal(true);
    } else if (
      tableData.status === "Occupied" ||
      tableData.status === "Unsettled"
    ) {
      fetchSubTables();
      setOpenKOTModal(true);
    }
  }, [tableData.status, tableData.fastFood]);

  /* ---------------- SYNC CART ---------------- */
  useEffect(() => {
    if (!activeBillId) return;

    setKot((prev) =>
      prev.map((kots) =>
        kots.id === activeBillId ? { ...kots, items: cart } : kots,
      ),
    );
  }, [cart, activeBillId]);
  useEffect(() => {
    console.log("kot", kot);
  }, [kot]);

  /* ---------------- FILTER ITEMS ---------------- */
  const foods = useMemo(() => {
    // ALL CATEGORY
    if (activeCategory === 0) {
      const allItems = items.flatMap((cat: any) =>
        cat.items.map((item: any) => ({
          ...item,
          catCode: cat.catCode,
          grpCode: cat.grpCode,
        })),
      );

      const unique = new Map();

      allItems.forEach((item: any) => {
        if (!unique.has(item.itemCode)) {
          unique.set(item.itemCode, item);
        }
      });

      return Array.from(unique.values()).filter((item: any) =>
        item.itemName.toLowerCase().includes(searchTerm.toLowerCase()),
      );
    }

    // NORMAL CATEGORY
    const category = items.find((cat: any) => cat.catCode === activeCategory);

    if (!category) return [];

    const unique = new Map();

    category.items.forEach((item: any) => {
      if (!unique.has(item.itemCode)) {
        unique.set(item.itemCode, item);
      }
    });

    return Array.from(unique.values()).filter((item: any) =>
      item.itemName.toLowerCase().includes(searchTerm.toLowerCase()),
    );
  }, [items, activeCategory, searchTerm]);
  /* ---------------- CART ACTIONS ---------------- */
  const addItemToCart = (food: any, selectedCategory: any) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === food.itemCode && !i.isAddon);

      // Item already exists in NEW cart
      if (existing) {
        return prev.map((i) =>
          i.id === food.itemCode ? { ...i, qty: i.qty + 1 } : i,
        );
      }

      // NEW item added to NEW cart
      setHasNewCartItem(true);

      return [
        ...prev,
        {
          id: food.itemCode,
          name: food.itemName.trim(),
          price: food.oidRate,
          qty: 1,
          category: selectedCategory.catCode,
          grpCode: Number(selectedCategory.grpCode),
          spcodes: "",
          note: "",
          itemDiscountAllowed: food.itemDiscountAllowed,
        },
      ];
    });
  };

  useEffect(() => {
    const handleScannerInput = (event: KeyboardEvent) => {
      const now = Date.now();

      // Scanner types very quickly
      if (lastBarcodeTime.current > 0 && now - lastBarcodeTime.current > 100) {
        barcodeBuffer.current = "";
      }

      lastBarcodeTime.current = now;

      // Scanner sends Enter after barcode
      if (event.key === "Enter") {
        const barcode = barcodeBuffer.current.trim();

        if (!barcode) {
          barcodeBuffer.current = "";
          return;
        }

        console.log("SCANNED BARCODE:", barcode);

        // Find item from all categories
        let foundFood: any = null;
        let foundCategory: any = null;

        for (const category of items) {
          const food = category.items.find(
            (item: any) => String(item.barcode ?? "").trim() === barcode,
          );

          if (food) {
            foundFood = food;
            foundCategory = category;
            break;
          }
        }

        if (!foundFood || !foundCategory) {
          console.log("BARCODE ITEM NOT FOUND:", barcode);

          toast.error(`Item not found: ${barcode}`);

          barcodeBuffer.current = "";
          lastBarcodeTime.current = 0;
          return;
        }

        console.log("ITEM FOUND:", foundFood.itemName);
        console.log("ITEM CODE:", foundFood.itemCode);

        // ⭐ ADD DIRECTLY TO CART
        addItemToCart(foundFood, foundCategory);

        barcodeBuffer.current = "";
        lastBarcodeTime.current = 0;

        return;
      }

      // Collect barcode characters
      if (event.key.length === 1) {
        barcodeBuffer.current += event.key;
      }
    };

    window.addEventListener("keydown", handleScannerInput);

    return () => {
      window.removeEventListener("keydown", handleScannerInput);
    };
  }, [items]);
  const updateQty = (id: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.id !== id));
      return;
    }

    setCart((prev) =>
      prev.map((i) =>
        i.id === id
          ? {
              ...i,
              qty,
            }
          : i,
      ),
    );
  };
  const handleAdd = async (itemCode: number) => {
    if (!session) {
      toast.error("Start table session first");
      return;
    }

    let selectedCategory: any = null;
    let food: any = null;

    for (const cat of items) {
      const found = cat.items.find((i: any) => i.itemCode === itemCode);

      if (found) {
        selectedCategory = cat;
        food = found;
        break;
      }
    }

    if (!food || !selectedCategory) return;

    try {
      setKotLoading(true);
      const branch = localStorage.getItem("branch") || "";

      const res = await getItemWiseAddOnDetailsList(branch, itemCode);

      console.log("ADDON RESPONSE", res);

      // ✅ HAS ADDONS
      if (res?.success && res?.data && res.data.length > 0) {
        // ✅ FIRST ADD MAIN ITEM

        setSelectedFood({
          food,
          category: selectedCategory,
        });

        setAddonItems(res.data);

        setSelectedAddons([]);

        setOpenAddonModal(true);

        return;
      }

      // ✅ NORMAL FOOD
      addItemToCart(food, selectedCategory);
    } catch (err) {
      console.error(err);

      addItemToCart(food, selectedCategory);
    } finally {
      setKotLoading(false);
    }
  };

  const increaseQty = (id: number) => {
    setCart((prev) =>
      prev.map((i) => (i.id === id ? { ...i, qty: i.qty + 1 } : i)),
    );
  };

  const decreaseQty = (id: number) => {
    setCart((prev) => {
      const updatedCart = prev
        .map((i) => (i.id === id ? { ...i, qty: i.qty - 1 } : i))
        .filter((i) => i.qty > 0);

      setHasNewCartItem(updatedCart.length > 0);

      return updatedCart;
    });
  };
  const updateCartNote = (id: number, spcodes: string, note: string) => {
    setCart((prev) => {
      const item = prev.find((i) => i.id === id);

      if (!item) return prev;

      // reduce qty of original
      const updated = prev
        .map((i) => (i.id === id ? { ...i, qty: i.qty - 1 } : i))
        .filter((i) => i.qty > 0);

      // add new item with instruction
      return [
        ...updated,
        {
          ...item,
          qty: 1,
          spcodes,
          note,
        },
      ];
    });
  };

  const handleAddonConfirm = () => {
    if (!selectedFood) return;

    setCart((prev) => {
      let updatedCart = [...prev];

      // ✅ Add the main item first
      const existingMain = updatedCart.find(
        (i) => i.id === selectedFood.food.itemCode && !i.isAddon,
      );

      if (existingMain) {
        updatedCart = updatedCart.map((i) =>
          i.id === selectedFood.food.itemCode && !i.isAddon
            ? { ...i, qty: i.qty + 1 }
            : i,
        );
      } else {
        updatedCart.push({
          id: selectedFood.food.itemCode,
          name: selectedFood.food.itemName.trim(),
          price: selectedFood.food.oidRate,
          qty: 1,
          category: selectedFood.category.catCode,
          grpCode: Number(selectedFood.category.grpCode),
          spcodes: "",
          note: "",
          itemDiscountAllowed: selectedFood.food.itemDiscountAllowed,
        });
      }

      // ✅ Add selected add-ons
      selectedAddons.forEach((addon) => {
        const existingAddon = updatedCart.findIndex(
          (i) => i.id === addon.addOnItemCode && i.isAddon,
        );

        if (existingAddon !== -1) {
          updatedCart[existingAddon] = {
            ...updatedCart[existingAddon],
            qty: updatedCart[existingAddon].qty + addon.qty,
          };
        } else {
          updatedCart.push({
            id: addon.addOnItemCode,
            name: addon.addOnName,
            price: addon.itemRate,
            qty: addon.qty,
            category: selectedFood.category.catCode,
            grpCode: Number(selectedFood.category.grpCode),
            spcodes: "",
            note: "",
            isAddon: true,
            itemDiscountAllowed: true,
          });
        }
      });

      return updatedCart;
    });

    setOpenAddonModal(false);
    setSelectedAddons([]);
    setSelectedFood(null);
  };

  const handleKOT = async () => {
    if (dayDetails?.openDayResponse?.success === false) {
      setAlertMsg(
        dayDetails?.openDayResponse?.message ||
          "Please open the day first to continue further!",
      );
      setAlertType("error");
      setAlertOpen(true);
      return; // 🚨 STOP KOT
    }

    try {
      const validateRes = await validateDay({
        posEntryDate: openDayDetails?.shiftDate || "",
        branchcode: appData?.user?.branch_code || "",
      });

      if (!validateRes?.success) {
        // toast.error(
        //   validateRes?.message ||
        //     ""
        // );
        return; // 🚨 Don't allow KOT
      }
    } catch (err: any) {
      console.error("Validate Day Error:", err);

      return;
    }
    if (!session || cart.length === 0) return;

    setKotLoading(true);

    const branch = localStorage.getItem("branch") || "";
    const outlet = localStorage.getItem("activeOltCode") || "";

    const isNC = selectedNcCode !== null && selectedNcCode !== 0;
    const taxType = taxSettings?.taxType || "normaltax"; // ✅ IMPORTANT
    const payload = {
      userCode: appData?.user?.userCode || 0,
      table: tableData.tableNumber || "",
      subTable: selectedSubTable || "A",
      outlet,
      outletName: activeOltName,
      waiter: session.waiterCode,
      waiterName: session.waiterName,
      pax: session.pax,

      food: cart.map((i) => ({
        id: i.id,
        food: i.name,
        code: i.id.toString(),
        price: i.price,
        qty: i.qty,
        comment: i.spcodes || "",
        category: i.category,
        grpCode: i.grpCode, // ✅ ADD THIS
        origQty: i.qty,
        itemDiscountAllowed: i.itemDiscountAllowed ?? true,
      })),

      total: cart.reduce((sum, i) => sum + i.price * i.qty, 0),
      totQty: cart.reduce((sum, i) => sum + i.qty, 0),
      taxType: taxType,
      branch,
      type: isNC ? "N" : "K",
      ncCode: isNC ? selectedNcCode : 0,
      ncRemarks: isNC ? ncRemarks : "",
      discountGroups: [""],
      discount: 0,
      discountType: "",
      discountRemarks: "",
      vRemarks: "1",

      mode: "ADD",
      subBillType: billGenerationSettings.subBillingType,
      plan: tableData.planId || "",
      guestName: tableData.guestName || "",
      guestCode: tableData.guestCode || "",
      checkInNo: tableData.checkinNo || "",
      kotMobileNo: "3456789021",

      homeDelivary: {
        guestCode: 0,
        titleGn1: 0,
        guestName: "",
        dob: new Date().toISOString(),
        address: "",
        city: "",
        phone: "",
        email: "",
        remarks: "",
        lastModify: new Date().toISOString(),
        discount: 0,
        branch_code: branch,
        isUpdate: 0,
      },
    };
    try {
      const res = await createOrder(payload);
      console.log("KOT Created:", res);
      /* ---------------- PRINT ---------------- */

      const printers = res.printers || [];
      const foodItems = res.food || [];

      const printerItemMap: Record<string, any[]> = {};

      printers.forEach((printer: any) => {
        const categoryIds = printer.categoryIds ?? [];

        const matchedItems = foodItems.filter((item: any) =>
          categoryIds.includes(Number(item.category)),
        );

        if (matchedItems.length > 0) {
          printerItemMap[printer.printerName || "default"] = matchedItems;
        }
      });
      const outlet = localStorage.getItem("activeOltCode") || "";

      const generateContent = (items: any[]) => ({
        title: isNC ? "NC KOT" : "KOT",
        kotId: res.kotId || res.kotID || res.kotNo || "",
        table: tableData.tableNumber,
        subTable: selectedSubTable || "A",
        ncDepName: res.ncDepName || "",
        waiter: session.waiterName,
        pax: session.pax,
        outletCode: outlet,
        items: items.map((item: any) => ({
          qty: item.origQty,
          name: item.food,
          instructions: item.comment ? item.comment.split(",") : [],
        })),
      });
      if (!IsDirectBill && printerSettings?.printingStatus === false) {
        // No printer mapping -> print all items to first configured printer
        if (Object.keys(printerItemMap).length === 0) {
          const defaultPrinter = printers[0];

          const result = await printKOT(
            defaultPrinter?.printerName || null,
            generateContent(foodItems),
            defaultPrinter?.ipAddress || "",
            KotConfigs,
            true,
          );

          if (!result.success) {
            toast.error(
              `❌ ${defaultPrinter?.printerName ?? "Default Printer"}: ${result.message}`,
            );
          }
        } else {
          for (const printer of printers) {
            const key = printer.printerName?.trim() || "default";

            const printerItems = printerItemMap[key];

            if (!printerItems) continue;

            const content = generateContent(printerItems);

            const printerName = printer.printerName?.trim() || null;

            // const isThermal = thermalKeywords.some((keyword) =>
            //   (printerName || "").toLowerCase().includes(keyword),
            // );

            const result = await printKOT(
              printerName,
              content,
              printer.ipAddress || "",
              KotConfigs,
              true,
            );

            if (!result.success) {
              toast.error(
                `❌ ${printerName ?? "Default Printer"}: ${result.message}`,
              );
            }
          }
        }
      }

      /* ---------- FAST FOOD BILL PRINT ---------- */

      if (
        tableData.fastFood === true &&
        printerSettings?.printingStatus === false
      ) {
        const defaultPrinter = res.printers?.[0];

        const printRes = await printBill(
          billData,
          res.fnBillResponse,
          _companyInfo,
          defaultPrinter?.ipAddress || "",
        );

        console.log("Bill Print:", printRes);
      }
      setCart([]);
      setSession(null);
      setSelectedNcCode(null);
      setNcRemarks("");
      if (directbill) {
        if (printerSettings?.printingStatus === false) {
          const defaultPrinter = res.printers?.[0];

          await newprintBill(
            res,
            _companyInfo,
            defaultPrinter?.ipAddress || "",
          );
        }

        setKotLoading(false);
        setOpenUnsettledPayment(true);

        if (isNC) {
          navigate("/NewOrder");
        }

        handleUnsettledSubTable(res?.fnBillResponse);
      }
      console.log("inside the kot isNC", isNC);

      if (tableData.fastFood === undefined && !directbill) {
        navigate("/NewOrder");
      }
      if (tableData.fastFood !== undefined) {
        setOpenPayment(false);
      }
      const savedSession = localStorage.getItem("fastfood_session");

      if (savedSession) {
        const parsed = JSON.parse(savedSession);

        setSession(parsed);
        setSelectedSubTable("A");
      }

      toast.success("KOT created & printed successfully! ✅");
    } catch (err) {
      console.error("Failed to create KOT:", err);
      toast.error("Failed to create KOT ❌");
    } finally {
      setKotLoading(false);
    }
  };

  const handleFastFoodKOT = async (data: any) => {
    const { paymentDetails } = data;
    if (!session || cart.length === 0) return;

    setKotLoading(true);

    const branch = localStorage.getItem("branch") || "";
    const outlet = localStorage.getItem("activeOltCode") || "";
    const isNC = selectedNcCode !== null && selectedNcCode !== 0;
    const payload = {
      userCode: appData?.user?.userCode || 0,
      table: tableData.tableNumber || "",
      subTable: selectedSubTable || "A",
      outlet,
      outletName: activeOltName,
      waiter: session.waiterCode,
      waiterName: session.waiterName,
      pax: session.pax,

      food: cart.map((i) => ({
        id: i.id,
        food: i.name,
        code: i.id.toString(),
        price: i.price,
        qty: i.qty,
        comment: i.spcodes || "",
        category: i.category,
        grpCode: i.grpCode, // ✅ ADD THIS
        origQty: i.qty,
        itemDiscountAllowed: i.itemDiscountAllowed ?? true,
      })),

      total: cart.reduce((sum, i) => sum + i.price * i.qty, 0),
      totQty: cart.reduce((sum, i) => sum + i.qty, 0),

      branch,
      type: isNC ? "N" : "K",
      ncCode: isNC ? selectedNcCode : 0,
      ncRemarks: isNC ? ncRemarks : "",

      discount: 0,
      discountType: "",
      discountRemarks: "",
      vRemarks: "1",
      discountGroups: [""],
      mode: "ADD",
      subBillType: billGenerationSettings.subBillingType,
      plan: "",
      guestName: "adc",
      guestCode: "234",
      checkInNo: "",
      kotMobileNo: "3456789021",

      homeDelivary: {
        guestCode: 0,
        titleGn1: 0,
        guestName: "",
        dob: new Date().toISOString(),
        address: "",
        city: "",
        phone: "",
        email: "",
        remarks: "",
        lastModify: new Date().toISOString(),
        discount: 0,
        branch_code: branch,
        isUpdate: 0,
      },
    };

    try {
      const res = await createOrder(payload);
      console.log("FastFood KOT:", res);

      const payload2 = {
        oltCode: Number(localStorage.getItem("activeOltCode") || 0),
        userCode: appData?.user?.userCode || 0,

        billId: res?.fnBillResponse?.billNo || 0,
        billNo: res?.fnBillResponse?.billNo || 0,

        tableNo: tableData.tableNumber || "",
        subTableNo: selectedSubTable || "A",

        discount: billData?.tax?.discount || 0,
        taxAmount: billData?.tax?.taxAmount || 0,
        tips: 0,

        changeAmount: 0,
        grandAmount: billData?.tax?.grandTotal || 0,
        guestCode: tableData.guestCode || "",
        guestName: tableData.guestName || "",
        checkInNo: tableData.checkinNo || "",
        billDate: new Date().toISOString(),
        branchCode: localStorage.getItem("branch") || "",

        paymentDetails: paymentDetails.map((p: any) => ({
          mode: p.mode || "",
          subMode: p.subMode || "",
          amount: Number(p.amount || 0),
          remarks: p.remarks || "",
        })),
      };
      console.log("payload2", payload2);

      const selttelbill = await settleBill(payload2);
      console.log("selttelbill", selttelbill);
      if (printerSettings?.printingStatus === false) {
        /* 🔥 PRINT KOT */
        const printers = res.printers || [];
        const foodItems = res.food || [];

        const printerItemMap: Record<string, any[]> = {};

        printers.forEach((printer: any) => {
          const categoryIds = printer.categoryIds ?? [];

          const matchedItems = foodItems.filter((item: any) =>
            categoryIds.includes(Number(item.category)),
          );

          if (matchedItems.length > 0) {
            printerItemMap[printer.printerName || "default"] = matchedItems;
          }
        });
        const outlet = localStorage.getItem("activeOltCode") || "";
        const generateContent = (items: any[]) => ({
          title: isNC ? "CANCEL NC KOT" : "CANCEL KOT",
          kotId: res.kotId || res.kotID || res.kotNo || "",
          table: tableData.tableNumber,
          subTable: selectedSubTable || "A",
          waiter: session.waiterName,
          pax: session.pax,
          outletCode: outlet,
          items: items.map((item: any) => ({
            qty: item.origQty || item.qty || 0,
            name: item.food,
            instructions: item.comment ? [item.comment] : [],
          })),
        });

        let hasError = false;
        // If no printer is configured, print everything to the default printer
        if (Object.keys(printerItemMap).length === 0) {
          const defaultPrinter = printers[0];

          const result = await printKOT(
            defaultPrinter?.printerName || null,
            generateContent(foodItems),
            defaultPrinter?.ipAddress || "",
            KotConfigs,
            true,
          );

          if (!result.success) {
            toast.error(
              `❌ ${defaultPrinter?.printerName ?? "Default Printer"}: ${result.message}`,
            );
          }
        } else {
          for (const rawPrinterName in printerItemMap) {
            const printerItems = printerItemMap[rawPrinterName];

            const content = generateContent(printerItems);

            const printerName = rawPrinterName?.trim() || null;

            const printer = printers.find(
              (p: any) => p.printerName === rawPrinterName,
            );

            // const isThermal = thermalKeywords.some((keyword) =>
            //   (printerName || "").toLowerCase().includes(keyword),
            // );

            const result = await printKOT(
              printerName,
              content,
              printer?.ipAddress || "",
              KotConfigs,
              true,
            );

            if (!result.success) {
              toast.error(
                `❌ ${printerName ?? "Default Printer"}: ${result.message}`,
              );
            }
          }
        }
        if (hasError) {
          toast.error("Some printers failed ❌");
        } else {
          toast.success("Items voided & printed successfully ✅");
        }
        setCart([]);
        setOpenPayment(false);
      }
      toast.success("FastFood Bill Printed ✅");
    } catch (err) {
      console.error(err);
      toast.error("FastFood KOT Failed ❌");
    } finally {
      setKotLoading(false);
    }
  };
  const handleVoid = async () => {
    if (!session || selectedVoidItems.length === 0) return;

    setKotLoading(true);

    const branch = localStorage.getItem("branch") || "";
    const outlet = localStorage.getItem("activeOltCode") || "";
    const isNC = selectedNcCode !== null && selectedNcCode !== 0;

    const payload = {
      userCode: appData?.user?.userCode || 0,
      table: tableData.tableNumber || "",
      subTable: selectedSubTable || "A",
      outlet,
      outletName: activeOltName,
      waiter: session.waiterCode,
      waiterName: session.waiterName,
      pax: session.pax,

      food: selectedVoidItems
        .filter((i) => i.qty > 0)
        .map((i) => ({
          id: i.id,
          food: i.name,
          code: i.id.toString(),
          price: i.price,
          qty: i.qty,
          comment: "",
          category: i.category || 0,
          origQty: i.origQty,
          itemDiscountAllowed: i.itemDiscountAllowed ?? true,
        })),

      total: selectedVoidItems.reduce(
        (sum, i) => sum + i.price * (i.origQty! - i.qty),
        0,
      ),

      totQty: selectedVoidItems.reduce(
        (sum, i) => sum + (i.origQty! - i.qty),
        0,
      ),

      branch,
      type: isNC ? "N" : "K",
      ncCode: 0,
      ncRemarks: "",

      discount: 0,
      discountType: "",
      discountRemarks: "",
      vRemarks: "1",
      discountGroups: [""],
      mode: "VOID",
      subBillType: billGenerationSettings.subBillingType,
      plan: "",
      guestName: "adc",
      guestCode: "234",
      checkInNo: "",
      kotMobileNo: "3456789021",

      homeDelivary: {
        guestCode: 0,
        titleGn1: 0,
        guestName: "",
        dob: new Date().toISOString(),
        address: "",
        city: "",
        phone: "",
        email: "",
        remarks: "",
        lastModify: new Date().toISOString(),
        discount: 0,
        branch_code: branch,
        isUpdate: 0,
      },
    };

    try {
      const res = await createOrder(payload);

      /* ---------------- PRINT SAME AS KOT ---------------- */
      if (printerSettings?.printingStatus === false) {
        const printers = res.printers || [];
        const foodItems = res.food || [];

        const printerItemMap: Record<string, any[]> = {};

        printers.forEach((printer: any) => {
          const categoryIds = printer.categoryIds ?? [];

          const matchedItems = foodItems.filter((item: any) =>
            categoryIds.includes(Number(item.category)),
          );

          if (matchedItems.length > 0) {
            printerItemMap[printer.printerName || "default"] = matchedItems;
          }
        });
        const outlet = localStorage.getItem("activeOltCode") || "";
        const generateContent = (items: any[]) => ({
          title: isNC ? "CANCEL NC KOT" : "CANCEL KOT",
          kotId: res.kotId || res.kotID || res.kotNo || "",
          table: tableData.tableNumber,
          subTable: selectedSubTable || "A",
          waiter: session.waiterName,
          pax: session.pax,
          outletCode: outlet,
          items: items.map((item: any) => ({
            qty: item.origQty || item.qty || 0,
            name: item.food,
            instructions: item.comment ? item.comment.split(",") : [],
          })),
        });

        const thermalKeywords = [
          "pos",
          "thermal",
          "epson tm",
          "tm-",
          "xp-",
          "tsp",
          "58mm",
          "80mm",
          "receipt",
          "usb printer",
          "rp",
          "gp",
        ];

        // No category mapping -> print everything to first configured printer
        if (Object.keys(printerItemMap).length === 0) {
          const defaultPrinter = printers[0];

          const result = await printKOT(
            defaultPrinter?.printerName || null,
            generateContent(foodItems),
            defaultPrinter?.ipAddress || "",
            KotConfigs,
            true,
          );

          if (!result.success) {
            toast.error(
              `❌ ${defaultPrinter?.printerName ?? "Default Printer"}: ${result.message}`,
            );
          }
        } else {
          for (const printer of printers) {
            const key = printer.printerName?.trim() || "default";

            const printerItems = printerItemMap[key];

            if (!printerItems) continue;

            const content = generateContent(printerItems);

            const printerName = printer.printerName?.trim() || null;

            const isThermal = thermalKeywords.some((keyword) =>
              (printerName || "").toLowerCase().includes(keyword),
            );

            const result = await printKOT(
              printerName,
              content,
              printer.ipAddress || "",
              KotConfigs,
              isThermal,
            );

            if (!result.success) {
              toast.error(
                `❌ ${printerName ?? "Default Printer"}: ${result.message}`,
              );
            }
          }
        }
      }

      toast.success("Items voided & printed successfully ✅");
      setSelectedVoidItems([]);
      if (tableData.fastFood === undefined) {
        navigate("/NewOrder");
      }
    } catch (err) {
      console.error("Void failed:", err);
      toast.error("Void failed ❌");
    } finally {
      setKotLoading(false);
    }
  };

  const categoryMap = useMemo(() => {
    const map = new Map<
      number,
      { catCode: number; grpCode: number; grpName: string }
    >();
    console.log("masterItems", masterItems);

    masterItems.forEach((cat) => {
      cat.items.forEach((item) => {
        map.set(item.itemCode, {
          catCode: cat.catCode,
          grpCode: Number(cat.grpCode),
          grpName: cat.grpName,
        });
      });
    });

    return map;
  }, [masterItems]);
  const buildBillPayload = (currentCart = cart) => {
    if (!session) return null;

    const branch = localStorage.getItem("branch") || "";
    const outlet = localStorage.getItem("activeOltCode") || "";
    const isNC = selectedNcCode !== null && selectedNcCode !== 0;

    const taxType = taxSettings?.taxType || "normaltax"; // ✅ IMPORTANT
    console.log("oldCartData", oldCartData);
    console.log("categoryMap", categoryMap);

    const oldFoods = oldCartData.flatMap((order: any) =>
      order.food.map((f: any) => {
        const meta = categoryMap.get(f.itemCode);
        console.log("f.catCode", f.catCode);

        return {
          id: f.itemCode,
          food: f.food,
          code: String(f.itemCode),
          price: f.price,
          qty: f.qty,
          comment: f.comment || "",
          category: meta?.catCode || 0,
          grpCode: meta?.grpCode || 0,
          origQty: f.origQty ?? f.qty,
          itemDiscountAllowed: f.itemDiscountAllowed ?? true,
        };
      }),
    );

    const newFoods = currentCart.map((i) => {
      const meta = categoryMap.get(i.id);
      // ✅ Collect unique discount groups

      return {
        id: i.id,
        food: i.name,
        code: String(i.id),
        price: i.price,
        qty: i.qty,
        comment: i.spcodes || "",
        category: i.category || meta?.catCode || 0,
        grpCode: i.grpCode || meta?.grpCode || 0,
        origQty: i.qty,
        itemDiscountAllowed: i.itemDiscountAllowed ?? true,
      };
    });
    const food = [...oldFoods, ...newFoods];

    return {
      userCode: appData?.user?.userCode || 0,
      table: tableData.tableNumber || "",
      subTable: selectedSubTable || "A",
      outlet,
      outletName: activeOltName,

      waiter: session.waiterCode,
      waiterName: session.waiterName,
      pax: session.pax,

      food,

      total: food.reduce((s, i) => s + i.price * i.qty, 0),
      totQty: food.reduce((s, i) => s + i.qty, 0),

      branch,
      type: isNC ? "N" : "K",
      ncCode: isNC ? selectedNcCode : 0,
      ncRemarks: isNC ? ncRemarks : "",

      discount: Number(discountValue || 0),
      discountType: discountType,
      discountIn: discountMode,
      discountRemarks: "",
      vRemarks: "1",

      mode: "ADD",
      subBillType: billGenerationSettings.subBillingType,
      discountGroups: selectedGroups,
      plan: tableData.planId || "",
      guestName: tableData.guestName || "",
      guestCode: tableData.guestCode || "",
      checkInNo: tableData.checkinNo || "",
      kotMobileNo: "",
      kotMinTimer: 0,
      taxType: taxType,
      homeDelivary: {
        guestCode: 0,
        titleGn1: 0,
        guestName: "",
        dob: new Date().toISOString(),
        address: "",
        city: "",
        phone: "",
        email: "",
        remarks: "",
        lastModify: new Date().toISOString(),
        discount: 0,
        branch_code: branch,
        isUpdate: 0,
      },
    };
  };
  const handlePrintBill = async (billData: any) => {
    setKotLoading(true);

    try {
      if (!billData) {
        throw new Error("No bill data");
      }

      // ✅ POST BILL
      const res = await postBill(billData);
      console.log("Bill Posted:", res);
      // ✅ PRINT BILL
      if (printerSettings?.printingStatus === false) {
        const printRes = await printBill(
          billData,
          res,
          _companyInfo,
          res.ipAddress || "", // <-- pass IP from postBill response
        );

        if (!printRes?.success) {
          throw new Error(printRes?.message || "Print failed");
        }
      }
      toast.success("Bill Printed Successfully ✅");

      if (tableData.fastFood === undefined) {
        navigate("/NewOrder");
      }

      return true;
    } catch (err: any) {
      console.error("Print Bill Error:", err);
      toast.error(err.message || "Print failed ❌");
      return false;
    } finally {
      setKotLoading(false);
    }
  };
  const handleGetBill = async (showPopup = true) => {
    if (directbill) {
      showPopup = false;
    }

    const payload = buildBillPayload();

    const res = await getBill(payload);

    const finalResponse = {
      cart: { ...payload },
      tax: {
        ...res,
        taxList: res.taxList || [],
        taxType: taxSettings?.taxType,
      },
      billingType: billGenerationSettings.billingType,
      subBillingType: billGenerationSettings.subBillingType,
    };

    setBillData(finalResponse);

    if (showPopup) {
      setShowInvoice(true);
    }

    return finalResponse;
  };
  /* ---------------- GLOBAL LOADER ---------------- */
  /* ---------------- GLOBAL LOADER ---------------- */
  if (loading || categoryLoading || kotLoading) {
    return <Loader />;
  }

  const selectedItem = cart.find((i) => i.id === instructionItemId);
  /* ---------------- UI ---------------- */

  const handleBillSettlement = async (data: any) => {
    const {
      paymentDetails,
      difference,
      payableAmount,
      isTransferToRoom,
      selectedTransferRoom,
    } = data;
    console.log(selectedTransferRoom);

    // ❌ Amount mismatch check
    if (difference !== 0) {
      toast.error(`Amount must match ₹${payableAmount}`);
      return;
    }

    // ✅ VALIDATION
    for (let p of paymentDetails) {
      const mode = paymentModes.find((m) => m.modeType === p.mode);

      if (mode && mode.subModes?.length > 0 && !p.subMode) {
        toast.error(`Select sub mode for ${p.mode}`);
        return;
      }

      if (!p.amount || p.amount <= 0) {
        toast.error(`Enter valid amount for ${p.mode}`);
        return;
      }
    }

    const bill = unbillData?.[0] || {};

    const finalPayload = {
      oltCode: Number(bill?.oltCode || 0),
      userCode: Number(bill?.userCode || 0),

      billId: Number(bill?.ksmId || 0),
      billNo: Number(bill?.ksmBillNo || 0),

      tableNo: isTransferToRoom
        ? selectedTransferRoom?.roomNo
        : bill?.ksmTblNo || "",
      subTableNo: bill?.ksmsubtblno || "",
      subBillType: "",
      plan: "",
      guestCode: selectedTransferRoom?.guestCode || "",
      guestName: selectedTransferRoom?.guestName || "",
      checkInNo: selectedTransferRoom?.checkinNo || "",
      discount: Number(bill?.ksmBillDiscount || 0),
      taxAmount: Number(bill?.ksmBillTaxAmt || 0),
      tips: Number(bill?.tips || 0),

      changeAmount: 0,
      grandAmount: payableAmount,

      billDate: new Date().toISOString(),
      branchCode: bill?.branch_Code || "",

      paymentDetails: paymentDetails.map((p: any) => ({
        mode: p.mode,
        subMode:
          p.mode?.toLowerCase() === "cash"
            ? "Cash"
            : p.mode?.toLowerCase() === "pluxee"
              ? "Pluxee"
              : p.mode?.toLowerCase() === "neft"
                ? "neft"
                : (p.subMode || "").trim(),
        amount: Number(p.amount),
        remarks: (p.remarks || "").trim(),
      })),
    };

    console.log("FINAL DATA:", finalPayload);

    try {
      setKotLoading(true);
      await settleBill(finalPayload);

      toast.success("Bill Settled Successfully ✅");

      setOpenUnsettledPayment(false);
      setUnbillData(null);
      navigate("/NewOrder");
    } catch (err) {
      console.error(err);
      toast.error("Settlement Failed ❌");
    } finally {
      setKotLoading(false); // ✅ Hide Loader
    }
  };
  const handleKotToNcKot = async () => {
    const isNC = selectedNcCode !== null && selectedNcCode !== 0;
    if (!openNcModal && !isNC) {
      setOpenNcModal(true);
      return;
    }
    try {
      const branch = localStorage.getItem("branch") || "";

      // ✅ collect selected KOT IDs from oldCartData
      const selectedKotIds = oldCartData
        .map((i: any) => Number(i.kotId))
        .filter((id: number) => !isNaN(id));

      if (!selectedKotIds.length) {
        toast.error("No KOT selected");
        return;
      }

      if (!selectedNcCode) {
        toast.error("Select NC Reason");
        return;
      }

      const payload = {
        kotId: selectedKotIds, // ✅ number[]
        tableNo: tableData.tableNumber || "",
        subTable: selectedSubTable || "A",
        branch: branch,
        ncCode: selectedNcCode,
        ncRemarks: ncRemarks || "",
        actionType: tableData.kotStatus === "KOT" ? "KOT2NC" : "NC2KOT",
      };

      console.log("KOT2NC Payload:", payload);

      const res = await postKotToNcKot(payload);

      console.log("KOT → NC Success:", res);
      toast.success("Converted to NC successfully ✅");

      // ✅ optional refresh
      await fetchOldCart(selectedSubTable);
      navigate("/NewOrder");
    } catch (err) {
      console.error("KOT → NC Failed:", err);
      toast.error("Conversion failed ❌");
    }
  };
  const handleSplitBillConfirm = async (payload: any) => {
    try {
      setKotLoading(true);

      const branch = localStorage.getItem("branch") || "";
      const outlet = Number(localStorage.getItem("activeOltCode") || 0);

      const originalKot = oldCartData?.[0] || {};
      const now = new Date().toISOString();

      const apiPayload = payload.bills.map((bill: any, billIndex: number) => {
        const subTableLetter = String.fromCharCode(65 + billIndex);

        const items = bill.items.map((item: any) => {
          const source = item.sourceDetails?.[0] || {};

          return {
            kotId: Number(source.kotId || originalKot.kotId || 0),
            id: Number(item.itemCode),
            food: item.itemName,
            code: String(item.itemCode),
            price: Number(item.rate || 0),
            qty: Number(item.quantity || 0),
            comment: source.comment || "",
            category: Number(source.catCode || 0),
            grpCode: Number(source.grpcode || 0),
            origQty: Number(item.quantity || 0),
            itemDiscountAllowed: source.itemDiscountAllowed ?? true,
          };
        });

        const subtotal = Number(bill.total || 0);

        const cgst = Number(((subtotal * 2.5) / 100).toFixed(2));
        const sgst = Number(((subtotal * 2.5) / 100).toFixed(2));

        return {
          afterBill: false,
          billType: "SPLIT",
          billCount: payload.billCount,
          noofCount: bill.billNo,

          kotId: Number(originalKot.kotId || 0),
          kotNo: Number(originalKot.kotId || 0),

          ksmId: 0,
          ksmBillNo: "",

          settledDate: now,
          kotTblNo: payload.tableNumber || "",
          oltCode: outlet,
          branch_Code: branch,

          billAmount: subtotal,
          billTaxAmt: cgst + sgst,
          billDiscount: 0,

          grpCode: 0,
          reason: "Split Bill",

          cart: {
            userCode: Number(appData?.user?.userCode || 0),
            table: payload.tableNumber || "",

            // ⭐ Dynamic subtable
            subTable: subTableLetter,

            outlet,
            outletName: activeOltName || "",
            waiter: Number(session?.waiterCode || 0),
            waiterName: session?.waiterName || "",
            pax: Number(session?.pax || 0),

            food: items,

            total: subtotal,
            totQty: Number(bill.totalQty || 0),

            branch,
            type: "K",
            ncCode: 0,
            ncRemarks: "",

            discount: 0,
            discountIn: "amt",
            discountType: "",
            discountRemarks: "",
            discountGroups: [""],

            vRemarks: "",
            mode: "ADD",
            subBillType: "",
            plan: tableData?.planId || "",
            guestName: tableData?.guestName || "",
            guestCode: tableData?.guestCode || "",
            checkInNo: tableData?.checkinNo || "",
            kotMobileNo: "",
            kotMinTimer: 0,
            taxType: taxSettings?.taxType || "normaltax",

            homeDelivary: {
              guestCode: 0,
              titleGn1: 0,
              guestName: "",
              dob: now,
              address: "",
              city: "",
              phone: "",
              email: "",
              remarks: "",
              lastModify: now,
              discount: 0,
              branch_code: branch,
              isUpdate: 0,
            },
          },
        };
      });

      console.log("SAVE SPLIT BILL API PAYLOAD:", apiPayload);

      // Get unique KOT IDs
      const kotIds = [
        ...new Set(
          oldCartData
            .map((order: any) => Number(order.kotId))
            .filter((id: number) => id > 0),
        ),
      ];

      // Convert IDs to comma-separated string
      const multiKots = kotIds.join(",");

      // true if multiple KOTs, false if only one
      const isMultiKOT = kotIds.length > 1;

      console.log("KOT IDs:", multiKots);
      console.log("Is Multi KOT:", isMultiKOT);

      const response = await saveSplitBillDetails(
        apiPayload,
        multiKots,
        isMultiKOT,
      );

      // PRINT ALL SPLIT BILLS
      const splitBills = response?.data || [];

      if (!Array.isArray(splitBills) || splitBills.length === 0) {
        throw new Error("No split bill details returned for printing");
      }

      const printerIp = splitBills[0]?.printers?.[0]?.ipAddress || "";

      if (printerSettings?.printingStatus === false) {
        const printResult = await printSplitBill(
          splitBills,
          _companyInfo,
          printerIp,
        );

        console.log("SPLIT BILL PRINT RESULT:", printResult);

        if (!printResult.success) {
          toast.error(printResult.message || "Split bill printing failed");
        } else {
          toast.success("All split bills printed successfully!");
        }
      }

      toast.success("Split Bills Saved Successfully");
      navigate("/NewOrder");
      setOpenSplitBill(false);
    } catch (error: any) {
      console.error("Split Bill Save Error:", error);

      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Failed to save split bills",
      );
    } finally {
      setKotLoading(false);
    }
  };
  const handleSplitBill = async () => {
    try {
      if (!oldCartData || oldCartData.length === 0) {
        toast.error("No existing KOT details found");
        return;
      }

      setKotLoading(true);

      const branch = localStorage.getItem("branch") || "";
      const outlet = Number(localStorage.getItem("activeOltCode") || 0);

      const payload = oldCartData.map((order: any) => ({
        kotId: Number(order.kotId || 0),
        kotNo: String(order.kotNo || ""),
        oltCode: Number(order.oltCode || outlet),
        kotTblNo: String(order.kotTblNo || tableData.tableNumber || ""),
        subTable: String(order.subTable || selectedSubTable || "A"),
        posDate: order.posDate || new Date().toISOString(),
        branch_code: order.branch_code || branch,
      }));

      console.log("Split Bill Payload:", payload);

      const response = await getKOTSplitBillDetails(payload);

      console.log("Split Bill API Response:", response);

      if (!response?.success) {
        toast.error(response?.message || "Failed to fetch split bill details");
        return;
      }

      const kotDetails = response?.data?.kotMasterAndDetails || [];

      if (kotDetails.length === 0) {
        toast.error("No items available for split bill");
        return;
      }

      setSplitBillData(kotDetails);
      setOpenSplitBill(true);
    } catch (error: any) {
      console.error("Split Bill API Error:", error);
      toast.error("Failed to fetch split bill details");
    } finally {
      setKotLoading(false);
    }
  };
  return (
    <div className="flex flex-col lg:flex-row h-[calc(100dvh-64px)] relative">
      {/* SIDEBAR */}

      <div className="w-full lg:w-auto flex-shrink-0">
        <CategorySidebar
          active={activeCategory}
          onSelect={setActiveCategory}
          categories={categories}
        />
      </div>

      <div className="flex flex-col flex-1 min-h-0">
        {/* SESSION INFO BAR - NOT SCROLLABLE */}
        {/* SESSION INFO BAR */}
        <div className="flex gap-2 overflow-x-auto p-2 border-b bg-white">
          {groups.map((g) => (
            <button
              key={g.grpCode}
              onClick={() => setActiveGroup(g.grpCode)} // 🔥 CORE
              className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap
        ${
          activeGroup === g.grpCode
            ? "bg-[#0576B2] text-white"
            : "bg-gray-100 text-gray-700"
        }`}
            >
              {g.grpName}
            </button>
          ))}
        </div>
        {session && tableData.fastFood === undefined && (
          <div className="flex items-center justify-between border-b bg-[#E0F0FA] px-3 sm:px-4 py-2 shadow-sm">
            {/* LEFT SIDE INFO */}
            <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm font-medium text-gray-700 overflow-hidden">
              {activeOltName && (
                <span className="flex items-center gap-1 bg-orange-100 text-orange-700 border border-orange-300 px-2 sm:px-3 py-1 rounded-md font-semibold whitespace-nowrap">
                  🏪 {activeOltName}
                </span>
              )}

              <span className="flex items-center gap-1 bg-blue-50 text-[#0576B2] px-2 sm:px-3 py-1 rounded-md whitespace-nowrap">
                🍽 Table {tableData.tableNumber}
              </span>

              <span className="flex items-center gap-1 bg-green-50 text-green-600 px-2 sm:px-3 py-1 rounded-md whitespace-nowrap">
                👥 {session.pax} Pax
              </span>

              <span className="flex items-center gap-1 bg-purple-50 text-purple-600 px-2 sm:px-3 py-1 rounded-md whitespace-nowrap">
                🧑‍🍳 {session.waiterName}
              </span>
              {selectedSubTable && (
                <span className="flex items-center gap-1 bg-yellow-50 text-yellow-700 px-2 sm:px-3 py-1 rounded-md whitespace-nowrap">
                  {selectedSubTable}
                </span>
              )}
            </div>

            {/* EDIT BUTTON */}
            {tableData.status === "Available" &&
              tableData.fastFood === undefined && (
                <button
                  onClick={() => setOpenSessionModal(true)}
                  className="flex items-center gap-1 rounded-md bg-[#0576B2] px-2 sm:px-3 py-1 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 transition whitespace-nowrap"
                >
                  ✏ Edit
                </button>
              )}
            {(tableData.status === "Occupied" ||
              tableData.status === "Unsettled") && (
              <button
                onClick={() => setOpenKOTModal(true)}
                className="flex items-center gap-1 rounded-md bg-[#0576B2] px-2 sm:px-3 py-1 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 transition whitespace-nowrap"
              >
                ✏ Edit
              </button>
            )}
          </div>
        )}
        <div className="mb-1">
          <input
            type="text"
            placeholder="Search food..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full border rounded-md px-3 py-2 focus:outline-none focus:ring focus:border-blue-300"
          />
        </div>
        {/* SCROLLABLE FOOD GRID */}
        <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 md:p-3 pb-20">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {foods.map((item) => (
              <FoodCard
                key={`${item.itemCode}-${item.itemName}`}
                id={item.itemCode}
                name={item.itemName.trim()}
                price={item.oidRate}
                image={item.thumb || ""}
                qty={
                  cart.find((c) => c.id === item.itemCode && !c.isAddon)?.qty ||
                  0
                }
                onAdd={handleAdd}
                onIncrease={increaseQty}
                onDecrease={decreaseQty}
              />
            ))}
          </div>
        </main>
      </div>

      {/* CART PANEL */}
      <div className="hidden lg:block">
        <CartPanel
          onSplitBill={handleSplitBill}
          canSplitBill={
            tableData.status === "Occupied" &&
            oldCartData.length > 0 &&
            tableData.fastFood === undefined
          }
          isBillButton={showBillButton}
          onUpdateQty={updateQty}
          totalAmount={totalAmount}
          directbill={directbill}
          isFastfood={tableData.fastFood}
          showPast={showPast}
          setShowPast={setShowPast}
          openNcModal={openNcModal}
          setOpenNcModal={setOpenNcModal}
          onConvertion={handleKotToNcKot}
          handleGetBill={handleGetBill}
          instructions={instructions}
          status={tableData?.status}
          kotStatus={tableData?.kotStatus}
          items={cart}
          pastItems={pastItems}
          ncReasons={ncReasons}
          selectedVoidItems={selectedVoidItems}
          setSelectedVoidItems={setSelectedVoidItems}
          selectedNcCode={selectedNcCode}
          setSelectedNcCode={setSelectedNcCode}
          ncRemarks={ncRemarks}
          setNcRemarks={setNcRemarks}
          onIncrease={increaseQty}
          onDecrease={decreaseQty}
          onClear={() => setCart([])}
          onUpdateNote={(id) => {
            setInstructionItemId(id);
            setOpenInstructionModal(true);
          }}
          onKOT={() => {
            // If waiter/pax must be selected first
            if (dontopenkotmodel && !session) {
              setOpenSessionModal(true);
              return;
            }

            if (tableData.fastFood === undefined) {
              handleKOT();
            } else {
              setOpenPayment(true);
            }
          }}
          onVoid={handleVoid}
          kotLoading={kotLoading}
        />
      </div>
      <SplitBillModal
        isOpen={openSplitBill}
        onClose={() => setOpenSplitBill(false)}
        kotData={splitBillData}
        tableNumber={tableData?.tableNumber}
        subTable={selectedSubTable}
        onConfirm={handleSplitBillConfirm}
      />

      {/* MOBILE CART */}
      <MobileCartButton
        onSplitBill={handleSplitBill}
        canSplitBill={
          tableData.status === "Occupied" &&
          oldCartData.length > 0 &&
          tableData.fastFood === undefined
        }
        isBillButton={showBillButton}
        totalAmount={totalAmount}
        onUpdateQty={updateQty}
        directbill={directbill}
        isFastfood={tableData.fastFood}
        showPast={showPast}
        setShowPast={setShowPast}
        openNcModal={openNcModal}
        setOpenNcModal={setOpenNcModal}
        onConvertion={handleKotToNcKot}
        handleGetBill={handleGetBill}
        onVoid={handleVoid}
        selectedVoidItems={selectedVoidItems}
        setSelectedVoidItems={setSelectedVoidItems}
        instructions={instructions}
        status={tableData?.status}
        kotStatus={tableData?.kotStatus}
        ncReasons={ncReasons}
        pastItems={pastItems}
        cart={cart}
        increaseQty={increaseQty}
        decreaseQty={decreaseQty}
        setCart={setCart}
        onUpdateNote={(id) => {
          setInstructionItemId(id);
          setOpenInstructionModal(true);
        }}
        onKOT={() => {
          // If waiter/pax must be selected first
          if (dontopenkotmodel && !session) {
            setOpenSessionModal(true);
            return;
          }

          if (tableData.fastFood === undefined) {
            handleKOT();
          } else {
            setOpenPayment(true);
          }
        }}
        kotLoading={kotLoading}
        selectedNcCode={selectedNcCode}
        setSelectedNcCode={setSelectedNcCode}
        ncRemarks={ncRemarks}
        setNcRemarks={setNcRemarks}
      />
      {/* SESSION MODAL */}
      <TableSessionModal
        dontopenkotmodel={dontopenkotmodel}
        isOpen={openSessionModal}
        initialPax={session?.pax}
        initialWaiter={session?.waiterCode}
        onClose={() => {
          setOpenSessionModal(false);
          navigate("/NewOrder");
        }}
        onStart={({ pax, waiterCode, waiterName }) => {
          const newBill: Bill = {
            id: Date.now(),
            pax,
            waiter: waiterName,
            items: [],
          };

          setSession({
            pax,
            waiterCode,
            waiterName,
          });
          setKot((prev) => [...prev, newBill]);
          setActiveBillId(newBill.id);
          setCart([]);
          setOpenSessionModal(false);
        }}
        branchcode={localStorage.getItem("branch") || ""}
      />

      {/* KOT MODAL */}
      <KotModal
        isOpen={openKOTModal}
        onUnsettledClick={handleUnsettledSubTable}
        bills={subTables}
        onClose={() => navigate("/NewOrder")}
        onSelectBill={async (sub) => {
          setSelectedSubTable(sub);

          setHasNewCartItem(false);
          setCart([]);
          setPastItems([]);

          await fetchOldCart(sub);

          setOpenKOTModal(false);
        }}
        onNewBill={() => {
          const next = getNextSubTable(subTables); // generate next letter
          setSelectedSubTable(next);
          setPastItems([]);

          setOpenKOTModal(false);
          setOpenSessionModal(true);
        }}
      />
      {showInvoice && billData && tableData.fastFood === undefined && (
        <InvoicePopup
          discountOptions={discountModes}
          groupOptions={groups}
          cart={billData.cart}
          tax={billData.tax}
          onClose={() => {
            setShowInvoice(false);
            setDiscountType("");
            setDiscountValue("");
          }}
          onPrint={() => handlePrintBill(billData)}
          showDiscount={showDiscount}
          setShowDiscount={setShowDiscount}
          discountType={discountType}
          setDiscountType={setDiscountType}
          selectedGroups={selectedGroups}
          setSelectedGroups={setSelectedGroups}
          discountValue={discountValue}
          setDiscountValue={setDiscountValue}
          reGetBill={handleGetBill}
          discountMode={discountMode}
          setDiscountMode={setDiscountMode}
        />
      )}

      <InstructionModal
        isOpen={openInstructionModal}
        onClose={() => setOpenInstructionModal(false)}
        existingNote={selectedItem?.note}
        existingSpcodes={selectedItem?.spcodes}
        instructions={instructions}
        onSave={(spcodes, note) => {
          if (instructionItemId !== null) {
            updateCartNote(instructionItemId, spcodes, note);
          }
          setInstructionItemId(null);
          setOpenInstructionModal(false);
        }}
      />
      <PaymentModal
        paymentModes={paymentModes}
        roomServiceList={roomServiceList}
        isOpen={openUnsettledPayment}
        unbillData={unbillData}
        billNo={unbillData?.[0]?.ksmBillNo || 0}
        refresh={() => navigate("/NewOrder")}
        onClose={() => {
          setOpenUnsettledPayment(false);
          setUnbillData(null);
          setOpenKOTModal(true);
          navigate("/NewOrder");
        }}
        onPay={handleBillSettlement}
      />
      <PaymentModalForFastFood
        paymentModes={paymentModes}
        isOpen={openPayment}
        onClose={() => setOpenPayment(false)}
        onPay={handleFastFoodKOT}
        runApi={handleGetBill}
        unbillData={billData}
      />
      <AlertPopup
        isOpen={alertOpen}
        message={alertMsg}
        type={alertType}
        onClose={() => setAlertOpen(false)}
      />
      {openAddonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-3">
          {/* POPUP */}
          <div
            className="
        w-full
        sm:w-[95vw]
        md:w-[85vw]
        lg:w-[70vw]
        xl:w-[65vw]

        max-w-6xl

        h-[85vh]   /* FIXED HEIGHT */
        rounded-3xl
        bg-white
        shadow-2xl

        overflow-hidden
        flex flex-col
      "
          >
            {/* HEADER */}
            <div className="bg-gradient-to-r from-[#0576B2] to-[#0EA5E9] px-4 sm:px-6 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-white text-xl sm:text-2xl font-bold">
                    Select Add Ons
                  </h2>

                  <p className="text-blue-100 text-xs sm:text-sm mt-1">
                    Customize your item with extra add-ons
                  </p>
                </div>

                <button
                  onClick={() => setOpenAddonModal(false)}
                  className="
              h-9 w-9 rounded-full
              bg-white/20 text-white
              flex items-center justify-center
              text-lg font-bold
            "
                >
                  ✕
                </button>
              </div>
            </div>

            {/* BODY */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-5">
              <div
                className="
            grid grid-cols-1
            sm:grid-cols-2
            md:grid-cols-3
            lg:grid-cols-4
            gap-4
          "
              >
                {addonItems.map((addon) => {
                  const selectedAddon = selectedAddons.find(
                    (a) => a.addOnItemCode === addon.addOnItemCode,
                  );

                  const qty = selectedAddon?.qty || 0;

                  return (
                    <div
                      key={addon.addOnItemCode}
                      className={`
                  rounded-2xl border overflow-hidden
                  transition-all duration-300
                  ${
                    qty > 0
                      ? "border-[#0576B2] shadow-lg bg-blue-50"
                      : "border-gray-200 bg-white"
                  }
                `}
                    >
                      {/* IMAGE */}
                      <div className="relative">
                        <img
                          src={
                            addon.thumb ||
                            addon.image ||
                            "https://placehold.co/400x250/png"
                          }
                          alt={addon.addOnName}
                          className="
                      h-32 sm:h-36 w-full
                      object-cover
                    "
                        />

                        {qty > 0 && (
                          <div
                            className="
                        absolute top-2 right-2
                        h-7 min-w-[28px]
                        px-2 rounded-full
                        bg-[#0576B2]
                        text-white text-xs font-bold
                        flex items-center justify-center
                      "
                          >
                            {qty}
                          </div>
                        )}
                      </div>

                      {/* CONTENT */}
                      <div className="p-3">
                        <h3
                          className="
                      text-sm sm:text-base
                      font-bold text-gray-800
                      line-clamp-1
                    "
                        >
                          {addon.addOnName}
                        </h3>

                        <p className="text-xs text-gray-500 mt-1">
                          Extra Add-On
                        </p>

                        {/* PRICE + QTY */}
                        <div className="mt-4 flex items-center justify-between">
                          <div>
                            <p
                              className="
                          text-lg sm:text-xl
                          font-extrabold
                          text-[#0576B2]
                        "
                            >
                              ₹{addon.itemRate}
                            </p>
                          </div>

                          {/* QTY CONTROLS */}
                          {qty === 0 ? (
                            <button
                              onClick={() => {
                                setSelectedAddons((prev) => [
                                  ...prev,
                                  {
                                    ...addon,
                                    qty: 1,
                                  },
                                ]);
                              }}
                              className="
                          rounded-xl
                          bg-[#0576B2]
                          px-4 py-2
                          text-sm font-semibold
                          text-white
                        "
                            >
                              ADD
                            </button>
                          ) : (
                            <div
                              className="
                          flex items-center gap-3
                          rounded-xl
                          bg-[#0576B2]
                          px-3 py-2
                          text-white
                        "
                            >
                              {/* MINUS */}
                              <button
                                onClick={() => {
                                  setSelectedAddons((prev) =>
                                    prev
                                      .map((a) =>
                                        a.addOnItemCode === addon.addOnItemCode
                                          ? {
                                              ...a,
                                              qty: a.qty - 1,
                                            }
                                          : a,
                                      )
                                      .filter((a) => a.qty > 0),
                                  );
                                }}
                                className="text-lg font-bold"
                              >
                                -
                              </button>

                              {/* QTY */}
                              <span className="min-w-[20px] text-center text-sm font-bold">
                                {qty}
                              </span>

                              {/* PLUS */}
                              <button
                                onClick={() => {
                                  setSelectedAddons((prev) =>
                                    prev.map((a) =>
                                      a.addOnItemCode === addon.addOnItemCode
                                        ? {
                                            ...a,
                                            qty: a.qty + 1,
                                          }
                                        : a,
                                    ),
                                  );
                                }}
                                className="text-lg font-bold"
                              >
                                +
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* FOOTER */}
            <div
              className="
          border-t bg-white
          px-4 sm:px-6 py-4
          flex items-center justify-between
        "
            >
              {/* LEFT */}
              <div>
                <p className="text-xs text-gray-500">Selected Add Ons</p>

                <p className="text-xl font-bold text-[#0576B2]">
                  {selectedAddons.reduce((s, i) => s + i.qty, 0)}
                </p>
              </div>

              {/* BUTTONS */}
              <div className="flex gap-3">
                <button
                  onClick={() => setOpenAddonModal(false)}
                  className="
              rounded-xl border
              border-gray-300
              px-4 py-2
              text-sm sm:text-base
            "
                >
                  Cancel
                </button>

                <div className="flex gap-3">
                  {selectedAddons.length === 0 ? (
                    <button
                      onClick={() => {
                        if (selectedFood) {
                          addItemToCart(
                            selectedFood.food,
                            selectedFood.category,
                          );
                        }

                        setOpenAddonModal(false);
                        setSelectedAddons([]);
                      }}
                      className="
        rounded-xl
        bg-gray-500
        px-5 py-2
        text-white
        font-semibold
      "
                    >
                      Skip
                    </button>
                  ) : (
                    <button
                      onClick={handleAddonConfirm}
                      className="
        rounded-xl
        bg-[#0576B2]
        px-5 py-2
        text-white
        font-semibold
      "
                    >
                      Add To Cart
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default OrderingBoard;
