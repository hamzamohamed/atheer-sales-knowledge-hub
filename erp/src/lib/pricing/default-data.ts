import type { EngineMaterial, PricingSettings } from "./engine";
import type { TemplateRules } from "./template-schema";

/** Starting values — every figure is editable in Settings / Material library. */
export const DEFAULT_PRICING_SETTINGS: PricingSettings = {
  vatPct: 15,
  wastePct: 12,
  edgeWastePct: 10,
  boardCostMode: "FULL_SHEETS",
  cuttingCostPerSheet: 20,
  edgeBandingLaborPerMeter: 1.5,
  laborRatePerHour: 45,
  installRatePerHour: 60,
  overheadPct: 12,
  pricingMode: "MARKUP",
  profitPct: 35,
  maxDiscountPct: 5,
  transportFee: 250,
};

export const DEFAULT_MATERIALS: (EngineMaterial & { supplier?: string })[] = [
  { code: "MLM-18-WHT", name: "Melamine board 18mm white", nameAr: "لوح ميلامين 18مم أبيض", category: "BOARD", unit: "SHEET", price: 145, sheetLength: 2440, sheetWidth: 1220, thickness: 18, supplier: "Al-Khashab Trading" },
  { code: "MLM-18-OAK", name: "Melamine board 18mm oak", nameAr: "لوح ميلامين 18مم بلوط", category: "BOARD", unit: "SHEET", price: 175, sheetLength: 2440, sheetWidth: 1220, thickness: 18, supplier: "Al-Khashab Trading" },
  { code: "MDF-18-HG", name: "High-gloss MDF 18mm", nameAr: "MDF لامع 18مم", category: "BOARD", unit: "SHEET", price: 320, sheetLength: 2440, sheetWidth: 1220, thickness: 18, supplier: "Gulf Panels" },
  { code: "HDF-6-WHT", name: "HDF back panel 6mm white", nameAr: "ظهر HDF 6مم أبيض", category: "BOARD", unit: "SHEET", price: 55, sheetLength: 2440, sheetWidth: 1220, thickness: 6, supplier: "Gulf Panels" },
  { code: "EDG-1-WHT", name: "PVC edge 1mm white", nameAr: "شريط حافة PVC 1مم أبيض", category: "EDGE_BANDING", unit: "METER", price: 2.5, supplier: "Al-Khashab Trading" },
  { code: "EDG-2-OAK", name: "PVC edge 2mm oak", nameAr: "شريط حافة PVC 2مم بلوط", category: "EDGE_BANDING", unit: "METER", price: 4, supplier: "Al-Khashab Trading" },
  { code: "HNG-SC", name: "Soft-close hinge", nameAr: "مفصلة هيدروليك", category: "HARDWARE", unit: "PIECE", price: 18, supplier: "Riyadh Hardware" },
  { code: "HDL-AL-160", name: "Aluminium handle 160mm", nameAr: "مقبض ألمنيوم 160مم", category: "HARDWARE", unit: "PIECE", price: 25, supplier: "Riyadh Hardware" },
  { code: "LEG-ADJ", name: "Adjustable cabinet leg", nameAr: "رجل خزانة قابلة للتعديل", category: "HARDWARE", unit: "PIECE", price: 6, supplier: "Riyadh Hardware" },
  { code: "BRK-WALL", name: "Wall-hanging bracket", nameAr: "حامل تعليق جداري", category: "HARDWARE", unit: "PIECE", price: 12, supplier: "Riyadh Hardware" },
  { code: "RAIL-WR", name: "Wardrobe hanging rail", nameAr: "ماسورة تعليق دولاب", category: "ACCESSORY", unit: "PIECE", price: 35, supplier: "Riyadh Hardware" },
];

const kitchenSlots = [
  { key: "BODY", label: "Carcass board", labelAr: "لوح الهيكل", category: "BOARD", defaultMaterialCode: "MLM-18-WHT" },
  { key: "BACK", label: "Back panel", labelAr: "لوح الظهر", category: "BOARD", defaultMaterialCode: "HDF-6-WHT" },
  { key: "DOOR", label: "Door board", labelAr: "لوح الأبواب", category: "BOARD", defaultMaterialCode: "MDF-18-HG" },
  { key: "EDGE", label: "Edge banding", labelAr: "شريط الحافة", category: "EDGE_BANDING", defaultMaterialCode: "EDG-1-WHT" },
  { key: "HINGE", label: "Hinges", labelAr: "المفصلات", category: "HARDWARE", defaultMaterialCode: "HNG-SC" },
  { key: "HANDLE", label: "Handles", labelAr: "المقابض", category: "HARDWARE", defaultMaterialCode: "HDL-AL-160" },
] as const;

export const DEFAULT_TEMPLATES: { code: string; name: string; nameAr: string; category: string; rules: TemplateRules }[] = [
  {
    code: "KIT-BASE",
    name: "Kitchen base cabinet",
    nameAr: "خزانة مطبخ سفلية",
    category: "Kitchen",
    rules: {
      params: [{ key: "shelves", label: "Shelves", labelAr: "عدد الرفوف", default: 1, min: 0, max: 4 }],
      variables: [
        { key: "t", expr: "18" },
        { key: "doors", expr: "if(W > 600, 2, 1)" },
      ],
      slots: [...kitchenSlots, { key: "LEGS", label: "Legs", labelAr: "الأرجل", category: "HARDWARE", defaultMaterialCode: "LEG-ADJ" }],
      panels: [
        { name: "Side", nameAr: "جانب", slot: "BODY", qty: "2", length: "H", width: "D", edgeLong: 1, edgeShort: 0 },
        { name: "Bottom", nameAr: "قاعدة", slot: "BODY", qty: "1", length: "W - 2*t", width: "D", edgeLong: 1, edgeShort: 0 },
        { name: "Top rail", nameAr: "مدادة علوية", slot: "BODY", qty: "2", length: "W - 2*t", width: "100", edgeLong: 1, edgeShort: 0 },
        { name: "Shelf", nameAr: "رف", slot: "BODY", qty: "shelves", length: "W - 2*t - 2", width: "D - 20", edgeLong: 1, edgeShort: 0 },
        { name: "Back", nameAr: "ظهر", slot: "BACK", qty: "1", length: "H - 2", width: "W - 2", edgeLong: 0, edgeShort: 0 },
        { name: "Door", nameAr: "باب", slot: "DOOR", qty: "doors", length: "H - 3", width: "(W - 3) / doors - 3", edgeLong: 2, edgeShort: 2 },
      ],
      hardware: [
        { name: "Hinges", nameAr: "مفصلات", slot: "HINGE", qty: "doors * 2" },
        { name: "Handles", nameAr: "مقابض", slot: "HANDLE", qty: "doors" },
        { name: "Legs", nameAr: "أرجل", slot: "LEGS", qty: "4" },
      ],
      laborHours: "1.5 + doors * 0.25 + shelves * 0.1",
      installHours: "0.75",
      limits: { minW: 300, maxW: 1200, minH: 600, maxH: 900, minD: 300, maxD: 650 },
    },
  },
  {
    code: "KIT-WALL",
    name: "Kitchen wall cabinet",
    nameAr: "خزانة مطبخ علوية",
    category: "Kitchen",
    rules: {
      params: [{ key: "shelves", label: "Shelves", labelAr: "عدد الرفوف", default: 2, min: 0, max: 4 }],
      variables: [
        { key: "t", expr: "18" },
        { key: "doors", expr: "if(W > 600, 2, 1)" },
      ],
      slots: [...kitchenSlots, { key: "BRACKET", label: "Wall brackets", labelAr: "حوامل التعليق", category: "HARDWARE", defaultMaterialCode: "BRK-WALL" }],
      panels: [
        { name: "Side", nameAr: "جانب", slot: "BODY", qty: "2", length: "H", width: "D", edgeLong: 1, edgeShort: 0 },
        { name: "Top & bottom", nameAr: "سقف وقاعدة", slot: "BODY", qty: "2", length: "W - 2*t", width: "D", edgeLong: 1, edgeShort: 0 },
        { name: "Shelf", nameAr: "رف", slot: "BODY", qty: "shelves", length: "W - 2*t - 2", width: "D - 20", edgeLong: 1, edgeShort: 0 },
        { name: "Back", nameAr: "ظهر", slot: "BACK", qty: "1", length: "H - 2", width: "W - 2", edgeLong: 0, edgeShort: 0 },
        { name: "Door", nameAr: "باب", slot: "DOOR", qty: "doors", length: "H - 3", width: "(W - 3) / doors - 3", edgeLong: 2, edgeShort: 2 },
      ],
      hardware: [
        { name: "Hinges", nameAr: "مفصلات", slot: "HINGE", qty: "doors * 2" },
        { name: "Handles", nameAr: "مقابض", slot: "HANDLE", qty: "doors" },
        { name: "Wall brackets", nameAr: "حوامل تعليق", slot: "BRACKET", qty: "2" },
      ],
      laborHours: "1.25 + doors * 0.25 + shelves * 0.1",
      installHours: "0.75",
      limits: { minW: 300, maxW: 1200, minH: 300, maxH: 1000, minD: 250, maxD: 400 },
    },
  },
  {
    code: "WRD-HINGED",
    name: "Hinged-door wardrobe",
    nameAr: "دولاب ملابس بأبواب مفصلية",
    category: "Bedroom",
    rules: {
      params: [{ key: "shelvesPerSection", label: "Shelves per section", labelAr: "رفوف لكل قسم", default: 3, min: 0, max: 8 }],
      variables: [
        { key: "t", expr: "18" },
        { key: "sections", expr: "max(1, ceil(W / 1000))" },
        { key: "dividers", expr: "sections - 1" },
        { key: "doors", expr: "max(2, ceil(W / 500))" },
        { key: "backs", expr: "ceil(W / 1200)" },
        { key: "shelfCount", expr: "shelvesPerSection * sections" },
      ],
      slots: [
        { key: "BODY", label: "Carcass board", labelAr: "لوح الهيكل", category: "BOARD", defaultMaterialCode: "MLM-18-OAK" },
        { key: "BACK", label: "Back panel", labelAr: "لوح الظهر", category: "BOARD", defaultMaterialCode: "HDF-6-WHT" },
        { key: "DOOR", label: "Door board", labelAr: "لوح الأبواب", category: "BOARD", defaultMaterialCode: "MLM-18-OAK" },
        { key: "EDGE", label: "Edge banding", labelAr: "شريط الحافة", category: "EDGE_BANDING", defaultMaterialCode: "EDG-2-OAK" },
        { key: "HINGE", label: "Hinges", labelAr: "المفصلات", category: "HARDWARE", defaultMaterialCode: "HNG-SC" },
        { key: "HANDLE", label: "Handles", labelAr: "المقابض", category: "HARDWARE", defaultMaterialCode: "HDL-AL-160" },
        { key: "RAIL", label: "Hanging rail", labelAr: "ماسورة التعليق", category: "ACCESSORY", defaultMaterialCode: "RAIL-WR" },
      ],
      panels: [
        { name: "Side", nameAr: "جانب", slot: "BODY", qty: "2", length: "H", width: "D", edgeLong: 1, edgeShort: 0 },
        { name: "Top & bottom", nameAr: "سقف وقاعدة", slot: "BODY", qty: "2", length: "W - 2*t", width: "D", edgeLong: 1, edgeShort: 0 },
        { name: "Divider", nameAr: "فاصل", slot: "BODY", qty: "dividers", length: "H - 2*t", width: "D - 20", edgeLong: 1, edgeShort: 0 },
        { name: "Shelf", nameAr: "رف", slot: "BODY", qty: "shelfCount", length: "(W - 2*t - dividers*t) / sections - 2", width: "D - 20", edgeLong: 1, edgeShort: 0 },
        { name: "Back", nameAr: "ظهر", slot: "BACK", qty: "backs", length: "H - 2", width: "W / backs - 2", edgeLong: 0, edgeShort: 0 },
        { name: "Door", nameAr: "باب", slot: "DOOR", qty: "doors", length: "H - 4", width: "W / doors - 3", edgeLong: 2, edgeShort: 2 },
      ],
      hardware: [
        { name: "Hinges", nameAr: "مفصلات", slot: "HINGE", qty: "doors * if(H > 2000, 4, 3)" },
        { name: "Handles", nameAr: "مقابض", slot: "HANDLE", qty: "doors" },
        { name: "Hanging rails", nameAr: "مواسير تعليق", slot: "RAIL", qty: "sections" },
      ],
      laborHours: "4 + doors * 0.5 + shelfCount * 0.15",
      installHours: "2 + doors * 0.3",
      limits: { minW: 800, maxW: 3600, minH: 1800, maxH: 2440, minD: 450, maxD: 650 },
    },
  },
];
