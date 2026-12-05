import React, { useState, useEffect } from 'react';
import {
  Store, Package, Plus, AlertTriangle, Camera, Search,
  Trash2, CheckCircle2, Sparkles,
  ShoppingCart, MessageSquare, Send, RotateCcw, Receipt, X,
  BookOpen, Wallet, Lock, Unlock, Image as ImageIcon, TrendingUp,
  Mic, ScanLine, Edit3, ArrowUp, ArrowDown, LogOut, Eye, EyeOff,
  History
} from 'lucide-react';

// --- SUPABASE CLOUD CONFIG ---
const SUPABASE_URL = 'https://mmkoddyasbocqdutqnrp.supabase.co';
const SUPABASE_KEY = 'sb_publishable_eUyEOoIagIQjnEglDslaRg_aWf85WWo';

async function sbFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Supabase error ${res.status}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// --- VALIDATION & SECURITY HELPERS ---
const isValidMobileOrEmail = (val: string): boolean => {
  const clean = val.trim();
  const mobileRegex = /^[6-9]\d{9}$/;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  return mobileRegex.test(clean) || emailRegex.test(clean);
};

const isValidOptionalPhone = (val: string): boolean => {
  const clean = val.trim();
  if (!clean) return true;
  return /^[6-9]\d{9}$/.test(clean);
};

const isValidUpiId = (val: string): boolean => {
  const clean = val.trim();
  if (!clean) return true;
  return /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(clean);
};

const normalizeNameKey = (name: string): string => {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
};

const cleanVoiceSearchQuery = (raw: string): string => {
  return raw
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const hashPin = (pin: string): string => {
  let hash = 0;
  const salted = `vyapar_salt_${pin}_2026`;
  for (let i = 0; i < salted.length; i++) {
    hash = (hash << 5) - hash + salted.charCodeAt(i);
    hash |= 0;
  }
  return `h_${Math.abs(hash)}`;
};

// --- TYPES ---
interface Variant {
  id: string;
  label: string;
  purchasePrice: number;
  sellingPrice: number;
  stock: number;
  lowStockLimit: number;
  deadStockDays?: number;
  lastSoldDate: string;
}

interface Product {
  id: string;
  name: string;
  category: string;
  photo?: string;
  variants: Variant[];
}

interface ShopProfile {
  id?: string;
  ownerEmail: string;
  shopName: string;
  upiId: string;
  shopType: 'Footwear' | 'Clothing' | 'Kirana' | 'General';
  ownerPinHash: string;
}

interface CartItem {
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  purchasePrice: number;
  sellingPrice: number;
  qty: number;
  returnedQty?: number;
  isCustom?: boolean;
}

interface Bill {
  id: string;
  date: string;
  isoDate: string;
  customerName: string;
  customerPhone: string;
  items: CartItem[];
  totalAmount: number;
  totalProfit: number;
  paymentMode: 'Cash' | 'UPI' | 'Udhaar';
  returned?: boolean;
}

interface CustomerUdhaar {
  id: string;
  name: string;
  phone: string;
  balance: number;
  lastUpdated: string;
}

interface UdhaarCollectionRecord {
  id: string;
  isoDate: string;
  customerName: string;
  amount: number;
}

interface WholesalerPaymentLog {
  id: string;
  date: string;
  amount: number;
  mode: 'Cash' | 'UPI';
  entryType?: 'Payment' | 'New Bill';
}

interface WholesalerEntry {
  id: string;
  dealerName: string;
  date: string;
  billAmount: number;
  paidAmount: number;
  note: string;
  billPhoto?: string;
  paymentHistory?: WholesalerPaymentLog[];
}

interface ExpenseItem {
  id: string;
  date: string;
  isoDate: string;
  title: string;
  amount: number;
}

interface VoiceParsedAction {
  type: 'udhaar' | 'sale' | 'expense';
  name: string;
  variantLabel: string;
  qty: number;
  amount: number;
  rawText: string;
}

interface ScannedBillItem {
  name: string;
  variantLabel: string;
  qty: number;
  newPurchasePrice: number;
  sellingPrice: number;
  oldPurchasePrice: number | null;
  addToStock: boolean;
}

const DEFAULT_VARIANTS_BY_TYPE: Record<string, string[]> = {
  Footwear: ['Size 6', 'Size 7', 'Size 8', 'Size 9', 'Size 10'],
  Clothing: ['S', 'M', 'L', 'XL', 'XXL'],
  Kirana: ['250g', '500g', '1kg', '5kg'],
  General: ['Standard', 'Premium'],
};

async function callSecureAI(parts: any[]) {
  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parts }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Server error ${res.status}`);
  }
  if (data?.result) return data.result;
  throw new Error('No response from AI');
}

function transliterateDevanagariToEnglish(input: string): string {
  const map: Record<string, string> = {
    'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
    'क': 'ka', 'ख': 'kha', 'ग': 'ga', 'घ': 'gha', 'च': 'cha', 'छ': 'chha', 'ज': 'ja', 'झ': 'jha',
    'ट': 'ta', 'ठ': 'tha', 'ड': 'da', 'ढ': 'dha', 'ण': 'na', 'त': 'ta', 'थ': 'tha', 'द': 'da', 'ध': 'dha', 'न': 'na',
    'प': 'pa', 'फ': 'pha', 'ब': 'ba', 'भ': 'bha', 'म': 'ma', 'य': 'ya', 'र': 'ra', 'ल': 'la', 'व': 'va',
    'श': 'sha', 'ष': 'sha', 'स': 'sa', 'ह': 'ha', 'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
    'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', '्': '', ' ': ' '
  };
  let out = '';
  for (const ch of input) {
    out += map[ch] !== undefined ? map[ch] : ch;
  }
  return out
    .replace(/a([aeiou])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function offlineFallbackParse(text: string): VoiceParsedAction {
  const lower = text.toLowerCase();
  const numMatch = text.match(/(\d+(\.\d+)?)/);
  const amount = numMatch ? Number(numMatch[1]) : 0;

  let type: 'udhaar' | 'sale' | 'expense' = 'udhaar';
  if (lower.includes('bik') || lower.includes('bech') || lower.includes('sale') || lower.includes('cash') || text.includes('बिक') || text.includes('बेच')) {
    type = 'sale';
  } else if (lower.includes('kharch') || lower.includes('chai') || lower.includes('bhada') || lower.includes('bijli') || text.includes('खर्च') || text.includes('चाय')) {
    type = 'expense';
  }

  let cleanedName = text
    .replace(/\d+/g, '')
    .replace(/(के|का|की|को|रुपये|रुपए|उधार|लिख|दो|ऐड|कर|बिक|गया|खर्चा|तारीख|ke|ka|ki|ko|rupaye|udhaar|likh|do|add|kar|sale|cash)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (/[\u0900-\u097F]/.test(cleanedName)) {
    cleanedName = transliterateDevanagariToEnglish(cleanedName);
  } else if (cleanedName) {
    cleanedName = cleanedName.replace(/\b\w/g, (c) => c.toUpperCase());
  }

  return {
    type,
    name: cleanedName || (type === 'expense' ? 'Shop Expense' : 'Customer'),
    variantLabel: '',
    qty: 1,
    amount,
    rawText: text,
  };
}

function parseWholesalerNoteHistory(note: string): WholesalerPaymentLog[] {
  if (!note) return [];
  const logs: WholesalerPaymentLog[] = [];
  const parts = note.split('|');
  parts.forEach((p, idx) => {
    const payMatch = p.match(/Paid\s*₹(\d+)\s*\((Cash|UPI)\)\s*on\s*([0-9\/\-]+)/i);
    if (payMatch) {
      logs.push({
        id: `legacy-pay-${idx}`,
        amount: Number(payMatch[1]),
        mode: payMatch[2].toUpperCase() === 'UPI' ? 'UPI' : 'Cash',
        date: payMatch[3],
        entryType: 'Payment',
      });
    }
    const billMatch = p.match(/Bill\s*\+₹(\d+)\s*on\s*([0-9\/\-]+)/i);
    if (billMatch) {
      logs.push({
        id: `legacy-bill-${idx}`,
        amount: Number(billMatch[1]),
        mode: 'Cash',
        date: billMatch[2],
        entryType: 'New Bill',
      });
    }
  });
  return logs;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'billing' | 'stock' | 'khata' | 'galla'>('billing');
  const [khataSubTab, setKhataSubTab] = useState<'customer' | 'wholesaler'>('customer');
  const [isStaffMode, setIsStaffMode] = useState(false);

  // Security PIN Lockout State
  const [failedPinAttempts, setFailedPinAttempts] = useState(0);
  const [pinLockedUntil, setPinLockedUntil] = useState<number>(0);

  const [shop, setShop] = useState<ShopProfile | null>(() => {
    const saved = localStorage.getItem('vyapar_shop');
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    if (parsed.ownerPin && !parsed.ownerPinHash) {
      parsed.ownerPinHash = hashPin(parsed.ownerPin);
      delete parsed.ownerPin;
    }
    return parsed;
  });

  const [products, setProducts] = useState<Product[]>(() => {
    const saved = localStorage.getItem('vyapar_products');
    return saved ? JSON.parse(saved) : [];
  });

  const [bills, setBills] = useState<Bill[]>(() => {
    const saved = localStorage.getItem('vyapar_bills');
    return saved ? JSON.parse(saved) : [];
  });

  const [udhaarList, setUdhaarList] = useState<CustomerUdhaar[]>(() => {
    const saved = localStorage.getItem('vyapar_udhaar');
    return saved ? JSON.parse(saved) : [];
  });

  const [udhaarCollections, setUdhaarCollections] = useState<UdhaarCollectionRecord[]>(() => {
    const saved = localStorage.getItem('vyapar_udhaar_collections');
    return saved ? JSON.parse(saved) : [];
  });

  const [wholesalers, setWholesalers] = useState<WholesalerEntry[]>(() => {
    const saved = localStorage.getItem('vyapar_wholesalers');
    return saved ? JSON.parse(saved) : [];
  });

  const [expenses, setExpenses] = useState<ExpenseItem[]>(() => {
    const saved = localStorage.getItem('vyapar_expenses');
    return saved ? JSON.parse(saved) : [];
  });

  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [loginIdInput, setLoginIdInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [shopName, setShopName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [shopType, setShopType] = useState<'Footwear' | 'Clothing' | 'Kirana' | 'General'>('Footwear');
  const [ownerPin, setOwnerPin] = useState('1234');

  // Stock Add & Edit States
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'dead'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isStockSearchListening, setIsStockSearchListening] = useState(false);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('');
  const [itemPhoto, setItemPhoto] = useState<string>('');
  const [deadStockDaysInput, setDeadStockDaysInput] = useState<number>(60);
  const [variants, setVariants] = useState<Variant[]>([]);

  // Billing & Voice Search States
  const [billSearch, setBillSearch] = useState('');
  const [isBillSearchListening, setIsBillSearchListening] = useState(false);
  const [selectedProductForVariant, setSelectedProductForVariant] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showDirectAmountModal, setShowDirectAmountModal] = useState(false);
  const [directItemName, setDirectItemName] = useState('');
  const [directAmount, setDirectAmount] = useState('');

  // Secret Cost Rate Peek (One-Time PIN per View)
  const [revealedCostKeys, setRevealedCostKeys] = useState<Record<string, boolean>>({});

  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'UPI' | 'Udhaar'>('Cash');
  const [completedBill, setCompletedBill] = useState<Bill | null>(null);
  const [showPastBillsModal, setShowPastBillsModal] = useState(false);
  const [pastBillSearch, setPastBillSearch] = useState('');

  // Partial Return Modal
  const [returnTargetBill, setReturnTargetBill] = useState<Bill | null>(null);
  const [returnSelections, setReturnSelections] = useState<Record<number, number>>({});

  const [showAddUdhaarModal, setShowAddUdhaarModal] = useState(false);
  const [uName, setUName] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uAmount, setUAmount] = useState('');

  const [showAddWholesalerModal, setShowAddWholesalerModal] = useState(false);
  const [wDealerName, setWDealerName] = useState('');
  const [wDate, setWDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [wBillAmt, setWBillAmt] = useState('');
  const [wPaidAmt, setWPaidAmt] = useState('');
  const [wNote, setWNote] = useState('');
  const [wPhoto, setWPhoto] = useState('');
  const [viewBillPhoto, setViewBillPhoto] = useState<string | null>(null);

  // Wholesaler Payment Jama & History Modal
  const [payWholesalerTarget, setPayWholesalerTarget] = useState<WholesalerEntry | null>(null);
  const [wPayInput, setWPayInput] = useState('');
  const [wPayMode, setWPayMode] = useState<'Cash' | 'UPI'>('Cash');
  const [viewHistoryWholesaler, setViewHistoryWholesaler] = useState<WholesalerEntry | null>(null);

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');

  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceParsed, setVoiceParsed] = useState<VoiceParsedAction | null>(null);
  const [voiceNote, setVoiceNote] = useState('');

  const [showOcrModal, setShowOcrModal] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrDealerName, setOcrDealerName] = useState('');
  const [ocrPhotoBase64, setOcrPhotoBase64] = useState('');
  const [ocrItems, setOcrItems] = useState<ScannedBillItem[]>([]);

  useEffect(() => {
    if (shop) localStorage.setItem('vyapar_shop', JSON.stringify(shop));
  }, [shop]);
  useEffect(() => {
    localStorage.setItem('vyapar_products', JSON.stringify(products));
  }, [products]);
  useEffect(() => {
    localStorage.setItem('vyapar_bills', JSON.stringify(bills));
  }, [bills]);
  useEffect(() => {
    localStorage.setItem('vyapar_udhaar', JSON.stringify(udhaarList));
  }, [udhaarList]);
  useEffect(() => {
    localStorage.setItem('vyapar_udhaar_collections', JSON.stringify(udhaarCollections));
  }, [udhaarCollections]);
  useEffect(() => {
    localStorage.setItem('vyapar_wholesalers', JSON.stringify(wholesalers));
  }, [wholesalers]);
  useEffect(() => {
    localStorage.setItem('vyapar_expenses', JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    if (shop?.id) {
      pullCloudData(shop.id);
    }
  }, [shop?.id]);

  // --- PIN VERIFICATION WITH LOCKOUT PROTECTION ---
  const verifyOwnerPin = (promptMessage: string): boolean => {
    if (Date.now() < pinLockedUntil) {
      const secsLeft = Math.ceil((pinLockedUntil - Date.now()) / 1000);
      alert(`Too many wrong PIN attempts! Locked for ${secsLeft} seconds.`);
      return false;
    }
    const enteredPin = prompt(promptMessage);
    if (enteredPin === null) return false;

    const expectedHash = shop?.ownerPinHash || hashPin('1234');
    if (hashPin(enteredPin.trim()) === expectedHash) {
      setFailedPinAttempts(0);
      return true;
    } else {
      const nextAttempts = failedPinAttempts + 1;
      setFailedPinAttempts(nextAttempts);
      if (nextAttempts >= 3) {
        setPinLockedUntil(Date.now() + 30000);
        setFailedPinAttempts(0);
        alert('3 wrong PIN attempts! Security lock active for 30 seconds.');
      } else {
        alert(`Incorrect PIN! (${3 - nextAttempts} attempts remaining)`);
      }
      return false;
    }
  };

  const pullCloudData = async (shopId: string) => {
    try {
      const [dbProds, dbBills, dbUdhaar, dbWholesalers, dbExpenses] = await Promise.all([
        sbFetch(`products?shop_id=eq.${shopId}&order=updated_at.desc`),
        sbFetch(`bills?shop_id=eq.${shopId}&order=created_at.desc`),
        sbFetch(`customer_udhaar?shop_id=eq.${shopId}`),
        sbFetch(`wholesalers?shop_id=eq.${shopId}`),
        sbFetch(`expenses?shop_id=eq.${shopId}`),
      ]);

      if (dbProds) {
        setProducts(
          dbProds.map((p: any) => ({
            id: p.id,
            name: p.name,
            category: p.category || 'General',
            photo: p.photo_url || '',
            variants: p.variants || [],
          }))
        );
      }
      if (dbBills) {
        setBills(
          dbBills.map((b: any) => ({
            id: b.id,
            date: b.date_str,
            isoDate: b.iso_date,
            customerName: b.customer_name,
            customerPhone: b.customer_phone || '',
            items: b.items || [],
            totalAmount: Number(b.total_amount),
            totalProfit: Number(b.total_profit || 0),
            paymentMode: b.payment_mode,
            returned: b.returned,
          }))
        );
      }
      if (dbUdhaar) {
        setUdhaarList(
          dbUdhaar.map((u: any) => ({
            id: u.id,
            name: u.name,
            phone: u.phone || '',
            balance: Number(u.balance),
            lastUpdated: u.last_updated || '',
          }))
        );
      }
      if (dbWholesalers) {
        setWholesalers(
          dbWholesalers.map((w: any) => ({
            id: w.id,
            dealerName: w.dealer_name,
            date: w.date_str,
            billAmount: Number(w.bill_amount),
            paidAmount: Number(w.paid_amount),
            note: w.note || '',
            billPhoto: w.bill_photo_url || undefined,
            paymentHistory: parseWholesalerNoteHistory(w.note || ''),
          }))
        );
      }
      if (dbExpenses) {
        const todayIsoStr = new Date().toISOString().split('T')[0];
        const normalExpenses: ExpenseItem[] = [];
        const syncedCollections: UdhaarCollectionRecord[] = [];

        dbExpenses.forEach((e: any) => {
          if (String(e.title).startsWith('__UDHAAR_COLLECTION__:')) {
            const custName = String(e.title).replace('__UDHAAR_COLLECTION__:', '').trim();
            syncedCollections.push({
              id: e.id,
              isoDate: e.iso_date || todayIsoStr,
              customerName: custName,
              amount: Number(e.amount),
            });
          } else {
            normalExpenses.push({
              id: e.id,
              date: e.date_str,
              isoDate: e.iso_date,
              title: e.title,
              amount: Number(e.amount),
            });
          }
        });

        setExpenses(normalExpenses);
        if (syncedCollections.length > 0) {
          setUdhaarCollections(syncedCollections);
        }
      }
    } catch {}
  };

  const syncProductToCloud = async (prod: Product, shopId?: string) => {
    const sid = shopId || shop?.id;
    if (!sid) return;
    try {
      await sbFetch('products', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          id: prod.id,
          shop_id: sid,
          name: prod.name,
          category: prod.category,
          photo_url: prod.photo || null,
          variants: prod.variants,
          updated_at: new Date().toISOString(),
        }),
      });
    } catch {}
  };

  const syncBillToCloud = async (bill: Bill, shopId?: string) => {
    const sid = shopId || shop?.id;
    if (!sid) return;
    try {
      await sbFetch('bills', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          id: bill.id,
          shop_id: sid,
          date_str: bill.date,
          iso_date: bill.isoDate,
          customer_name: bill.customerName,
          customer_phone: bill.customerPhone,
          items: bill.items,
          total_amount: bill.totalAmount,
          total_profit: bill.totalProfit,
          payment_mode: bill.paymentMode,
          returned: bill.returned || false,
        }),
      });
    } catch {}
  };

  const syncUdhaarToCloud = async (u: CustomerUdhaar, shopId?: string) => {
    const sid = shopId || shop?.id;
    if (!sid) return;
    try {
      await sbFetch('customer_udhaar', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          id: u.id,
          shop_id: sid,
          name: u.name,
          phone: u.phone,
          balance: u.balance,
          last_updated: u.lastUpdated,
        }),
      });
    } catch {}
  };

  const syncWholesalerToCloud = async (w: WholesalerEntry, shopId?: string) => {
    const sid = shopId || shop?.id;
    if (!sid) return;
    try {
      await sbFetch('wholesalers', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          id: w.id,
          shop_id: sid,
          dealer_name: w.dealerName,
          date_str: w.date,
          bill_amount: w.billAmount,
          paid_amount: w.paidAmount,
          note: w.note,
          bill_photo_url: w.billPhoto || null,
        }),
      });
    } catch {}
  };

  const syncExpenseToCloud = async (exp: ExpenseItem, shopId?: string) => {
    const sid = shopId || shop?.id;
    if (!sid) return;
    try {
      await sbFetch('expenses', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          id: exp.id,
          shop_id: sid,
          date_str: exp.date,
          iso_date: exp.isoDate,
          title: exp.title,
          amount: exp.amount,
        }),
      });
    } catch {}
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidMobileOrEmail(loginIdInput)) {
      alert('Please enter a valid 10-digit Indian Mobile Number or valid Email ID!');
      return;
    }
    if (shopName.trim().length < 2) {
      alert('Please enter a valid Shop Name (minimum 2 characters).');
      return;
    }
    if (!isValidUpiId(upiId)) {
      alert('Please enter a valid UPI ID (e.g. 9876543210@ybl) or leave it blank.');
      return;
    }
    if (!/^\d{4}$/.test(ownerPin)) {
      alert('Owner Security PIN must be exactly 4 digits (e.g. 1234).');
      return;
    }

    setAuthLoading(true);
    try {
      const cleanId = loginIdInput.trim().toLowerCase();
      const created = await sbFetch('shops', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          owner_email: cleanId,
          shop_name: shopName.trim(),
          upi_id: upiId.trim(),
          shop_type: shopType,
          owner_pin: ownerPin,
        }),
      });
      const dbShop = created?.[0];
      const profile: ShopProfile = {
        id: dbShop?.id,
        ownerEmail: cleanId,
        shopName: shopName.trim(),
        upiId: upiId.trim(),
        shopType,
        ownerPinHash: hashPin(ownerPin),
      };
      setShop(profile);
      if (dbShop?.id) await pullCloudData(dbShop.id);
    } catch {
      setShop({
        ownerEmail: loginIdInput.trim().toLowerCase(),
        shopName: shopName.trim(),
        upiId: upiId.trim(),
        shopType,
        ownerPinHash: hashPin(ownerPin),
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleExistingShopLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidMobileOrEmail(loginIdInput)) {
      alert('Please enter a valid 10-digit Mobile Number or valid Email ID!');
      return;
    }
    setAuthLoading(true);
    try {
      const cleanId = encodeURIComponent(loginIdInput.trim().toLowerCase());
      const rows = await sbFetch(`shops?owner_email=eq.${cleanId}`);
      if (!rows || rows.length === 0) {
        alert('No shop found with this Mobile / Email. Please select "Create New Shop".');
        setAuthLoading(false);
        return;
      }
      const dbShop = rows[0];
      const profile: ShopProfile = {
        id: dbShop.id,
        ownerEmail: dbShop.owner_email,
        shopName: dbShop.shop_name,
        upiId: dbShop.upi_id || '',
        shopType: dbShop.shop_type || 'General',
        ownerPinHash: hashPin(dbShop.owner_pin || '1234'),
      };
      setShop(profile);
      await pullCloudData(dbShop.id);
    } catch (err: any) {
      alert(`Login Error: ${err?.message || 'Please check your internet connection'}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    if (confirm('Logout from this shop? (Your data remains safely backed up in the cloud)')) {
      localStorage.removeItem('vyapar_shop');
      localStorage.removeItem('vyapar_products');
      localStorage.removeItem('vyapar_bills');
      localStorage.removeItem('vyapar_udhaar');
      localStorage.removeItem('vyapar_udhaar_collections');
      localStorage.removeItem('vyapar_wholesalers');
      localStorage.removeItem('vyapar_expenses');
      setShop(null);
      setProducts([]);
      setBills([]);
      setUdhaarList([]);
      setUdhaarCollections([]);
      setWholesalers([]);
      setExpenses([]);
    }
  };

  const compressImage = (file: File, maxWidth: number, callback: (base64: string) => void) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = maxWidth / img.width;
        canvas.width = maxWidth;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        callback(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const toggleStaffMode = () => {
    if (!isStaffMode) {
      setIsStaffMode(true);
      setRevealedCostKeys({});
      setActiveTab('billing');
      alert('Staff Mode ON: Profit, Cost Price & Khata are now locked.');
    } else {
      if (verifyOwnerPin('Enter 4-digit Owner PIN (Default: 1234):')) {
        setIsStaffMode(false);
      }
    }
  };

  // --- ONE-TIME PIN COST RATE PEEK (ALWAYS ASKS PIN ON EVERY VIEW) ---
  const handleToggleCostPeek = (key: string) => {
    if (revealedCostKeys[key]) {
      setRevealedCostKeys((prev) => ({ ...prev, [key]: false }));
      return;
    }
    if (verifyOwnerPin('Enter 4-digit Owner PIN to view Cost Rate once:')) {
      setRevealedCostKeys({ [key]: true });
    }
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    const defaults = DEFAULT_VARIANTS_BY_TYPE[shop?.shopType || 'General'];
    const today = new Date().toISOString().split('T')[0];
    setDeadStockDaysInput(60);
    setVariants(
      defaults.map((label, idx) => ({
        id: `${Date.now()}-${idx}`,
        label,
        purchasePrice: 0,
        sellingPrice: 0,
        stock: 0,
        lowStockLimit: 2,
        deadStockDays: 60,
        lastSoldDate: today,
      }))
    );
    setItemName('');
    setItemCategory(shop?.shopType || 'General');
    setItemPhoto('');
    setShowAddModal(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setItemName(product.name);
    setItemCategory(product.category);
    setItemPhoto(product.photo || '');
    setDeadStockDaysInput(product.variants[0]?.deadStockDays || 60);
    setVariants(product.variants.map((v) => ({ ...v })));
    setShowAddModal(true);
  };

  const addCustomVariantRow = () => {
    const today = new Date().toISOString().split('T')[0];
    setVariants([
      ...variants,
      {
        id: `${Date.now()}`,
        label: '',
        purchasePrice: 0,
        sellingPrice: 0,
        stock: 0,
        lowStockLimit: 2,
        deadStockDays: deadStockDaysInput,
        lastSoldDate: today,
      },
    ]);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (itemName.trim().length < 2) {
      alert('Please enter a valid item name (minimum 2 characters).');
      return;
    }
    const validVariants = variants
      .filter((v) => v.label.trim() !== '' && (v.stock > 0 || v.sellingPrice > 0))
      .map((v) => ({
        ...v,
        purchasePrice: Math.max(0, Number(v.purchasePrice) || 0),
        sellingPrice: Math.max(0, Number(v.sellingPrice) || 0),
        stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
        deadStockDays: deadStockDaysInput || 60,
      }));

    if (validVariants.length === 0) {
      alert('Please enter at least one valid Size/Rate with Selling Price or Stock.');
      return;
    }

    if (editingProduct) {
      const updatedProd: Product = {
        ...editingProduct,
        name: itemName.trim(),
        category: itemCategory.trim() || 'General',
        photo: itemPhoto,
        variants: validVariants,
      };
      setProducts(products.map((p) => (p.id === editingProduct.id ? updatedProd : p)));
      syncProductToCloud(updatedProd);
    } else {
      const newProduct: Product = {
        id: Date.now().toString(),
        name: itemName.trim(),
        category: itemCategory.trim() || 'General',
        photo: itemPhoto,
        variants: validVariants,
      };
      setProducts([newProduct, ...products]);
      syncProductToCloud(newProduct);
    }
    setEditingProduct(null);
    setShowAddModal(false);
  };

  const loadDemoData = () => {
    const oldDate = new Date();
    oldDate.setDate(oldDate.getDate() - 75);
    const oldDateStr = oldDate.toISOString().split('T')[0];
    const todayStr = new Date().toISOString().split('T')[0];

    const demoItems: Product[] = [
      {
        id: `${Date.now()}-1`,
        name: 'Puma Running Shoes',
        category: 'Sports Shoes',
        variants: [
          { id: 'v1', label: 'Size 7', purchasePrice: 900, sellingPrice: 1350, stock: 4, lowStockLimit: 2, deadStockDays: 60, lastSoldDate: todayStr },
          { id: 'v2', label: 'Size 8', purchasePrice: 900, sellingPrice: 1350, stock: 1, lowStockLimit: 2, deadStockDays: 60, lastSoldDate: todayStr },
          { id: 'v3', label: 'Size 9', purchasePrice: 900, sellingPrice: 1350, stock: 5, lowStockLimit: 2, deadStockDays: 60, lastSoldDate: todayStr },
        ],
      },
      {
        id: `${Date.now()}-2`,
        name: 'Cotton Formal Shirt',
        category: 'Men Wear',
        variants: [
          { id: 'v4', label: 'M (₹450)', purchasePrice: 300, sellingPrice: 450, stock: 8, lowStockLimit: 3, deadStockDays: 60, lastSoldDate: todayStr },
          { id: 'v5', label: 'L (₹650)', purchasePrice: 420, sellingPrice: 650, stock: 2, lowStockLimit: 3, deadStockDays: 60, lastSoldDate: todayStr },
          { id: 'v6', label: 'XL (₹850)', purchasePrice: 550, sellingPrice: 850, stock: 6, lowStockLimit: 2, deadStockDays: 60, lastSoldDate: oldDateStr },
        ],
      },
    ];
    setProducts(demoItems);
    demoItems.forEach((p) => syncProductToCloud(p));
  };

  const deleteProduct = async (id: string) => {
    if (!confirm('Delete this item from stock?')) return;
    setProducts(products.filter((p) => p.id !== id));
    if (shop?.id) {
      try {
        await sbFetch(`products?id=eq.${id}`, { method: 'DELETE' });
      } catch {}
    }
  };

  // --- REUSABLE VOICE SEARCH FOR BILLING & STOCK (CLEANS TRAILING PUNCTUATION LIKE "puma.") ---
  const triggerVoiceSearch = (target: 'billing' | 'stock') => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Voice search is not supported in this browser.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    if (target === 'billing') setIsBillSearchListening(true);
    else setIsStockSearchListening(true);

    recognition.onresult = (event: any) => {
      let spoken = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        spoken += event.results[i][0].transcript;
      }
      const transliterated = /[\u0900-\u097F]/.test(spoken)
        ? transliterateDevanagariToEnglish(spoken)
        : spoken;
      const cleaned = cleanVoiceSearchQuery(transliterated);

      if (target === 'billing') setBillSearch(cleaned);
      else setSearchQuery(cleaned);
    };

    recognition.onend = () => {
      if (target === 'billing') setIsBillSearchListening(false);
      else setIsStockSearchListening(false);
    };

    recognition.onerror = () => {
      if (target === 'billing') setIsBillSearchListening(false);
      else setIsStockSearchListening(false);
    };

    recognition.start();
  };

  // --- SMART MULTI-WORD ITEM FILTER ---
  const matchesSmartQuery = (product: Product, rawQuery: string): boolean => {
    const cleaned = cleanVoiceSearchQuery(rawQuery).toLowerCase();
    if (!cleaned) return true;
    const words = cleaned.split(' ').filter(Boolean);
    const searchableText = `${product.name} ${product.category} ${product.variants.map((v) => v.label).join(' ')}`.toLowerCase();
    return words.every((w) => searchableText.includes(w));
  };

  // --- STOCK CAP HELPERS ---
  const getAvailableStock = (productId: string, variantId: string): number => {
    const prod = products.find((p) => p.id === productId);
    const variant = prod?.variants.find((v) => v.id === variantId);
    return variant ? variant.stock : 9999;
  };

  const addToCart = (product: Product, variant: Variant) => {
    if (variant.stock <= 0) {
      alert(`${product.name} (${variant.label}) is Out of Stock!`);
      return;
    }
    const existingIndex = cart.findIndex((c) => c.productId === product.id && c.variantId === variant.id);
    if (existingIndex > -1) {
      const updated = [...cart];
      if (updated[existingIndex].qty + 1 > variant.stock) {
        alert(`Only ${variant.stock} pcs available in stock!`);
        return;
      }
      updated[existingIndex].qty += 1;
      setCart(updated);
    } else {
      setCart([
        ...cart,
        {
          productId: product.id,
          productName: product.name,
          variantId: variant.id,
          variantLabel: variant.label,
          purchasePrice: variant.purchasePrice,
          sellingPrice: variant.sellingPrice,
          qty: 1,
        },
      ]);
    }
    setSelectedProductForVariant(null);
  };

  const handleAddDirectAmount = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(directAmount);
    if (!amt || amt <= 0) {
      alert('Please enter a valid positive amount.');
      return;
    }
    setCart([
      ...cart,
      {
        productId: `custom-${Date.now()}`,
        productName: directItemName.trim() || 'General Item',
        variantId: 'direct',
        variantLabel: 'Direct Rate',
        purchasePrice: 0,
        sellingPrice: amt,
        qty: 1,
        isCustom: true,
      },
    ]);
    setDirectItemName('');
    setDirectAmount('');
    setShowDirectAmountModal(false);
  };

  const updateCartQty = (index: number, delta: number) => {
    const updated = [...cart];
    const item = updated[index];
    const newQty = item.qty + delta;
    if (newQty <= 0) {
      updated.splice(index, 1);
      setCart(updated);
      return;
    }
    if (!item.isCustom && delta > 0) {
      const maxStock = getAvailableStock(item.productId, item.variantId);
      if (newQty > maxStock) {
        alert(`Stock limit reached! Only ${maxStock} pcs available.`);
        return;
      }
    }
    updated[index].qty = newQty;
    setCart(updated);
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.sellingPrice * item.qty, 0);

  // --- AUTO-MERGE SAME CUSTOMER NAME IN UDHAAR ---
  const addOrUpdateCustomerUdhaar = (name: string, phone: string, amountDelta: number) => {
    const todayStr = new Date().toLocaleDateString('en-IN');
    const cleanName = name.trim().replace(/\s+/g, ' ');
    const targetKey = normalizeNameKey(cleanName);

    setUdhaarList((prev) => {
      const existingIdx = prev.findIndex((u) => normalizeNameKey(u.name) === targetKey);
      if (existingIdx > -1) {
        const updated = [...prev];
        const mergedEntry: CustomerUdhaar = {
          ...updated[existingIdx],
          balance: Math.max(0, updated[existingIdx].balance + amountDelta),
          phone: phone.trim() || updated[existingIdx].phone,
          lastUpdated: todayStr,
        };
        updated[existingIdx] = mergedEntry;
        syncUdhaarToCloud(mergedEntry);
        return updated;
      } else if (amountDelta > 0) {
        const newEntry: CustomerUdhaar = {
          id: Date.now().toString(),
          name: cleanName,
          phone: phone.trim(),
          balance: amountDelta,
          lastUpdated: todayStr,
        };
        syncUdhaarToCloud(newEntry);
        return [newEntry, ...prev];
      }
      return prev;
    });
  };

  // --- AUTO-MERGE SAME DEALER/COMPANY NAME IN WHOLESALER KHATA ---
  const addOrMergeWholesalerBill = (
    dealerName: string,
    dateStr: string,
    billAmt: number,
    paidAmt: number,
    noteText: string,
    photoData?: string
  ) => {
    const cleanDealer = dealerName.trim().replace(/\s+/g, ' ');
    const targetKey = normalizeNameKey(cleanDealer);
    const todayStr = new Date().toLocaleDateString('en-IN');

    setWholesalers((prev) => {
      const existingIdx = prev.findIndex((w) => normalizeNameKey(w.dealerName) === targetKey);

      const newLogs: WholesalerPaymentLog[] = [
        {
          id: `${Date.now()}-bill`,
          date: dateStr || todayStr,
          amount: billAmt,
          mode: 'Cash',
          entryType: 'New Bill',
        },
      ];
      if (paidAmt > 0) {
        newLogs.push({
          id: `${Date.now()}-pay`,
          date: dateStr || todayStr,
          amount: paidAmt,
          mode: 'Cash',
          entryType: 'Payment',
        });
      }

      if (existingIdx > -1) {
        const updated = [...prev];
        const existing = updated[existingIdx];
        const existingLogs =
          existing.paymentHistory && existing.paymentHistory.length > 0
            ? existing.paymentHistory
            : parseWholesalerNoteHistory(existing.note);

        const combinedLogs = [...existingLogs, ...newLogs];
        const mergedEntry: WholesalerEntry = {
          ...existing,
          date: dateStr || existing.date,
          billAmount: existing.billAmount + billAmt,
          paidAmount: existing.paidAmount + paidAmt,
          billPhoto: photoData || existing.billPhoto,
          paymentHistory: combinedLogs,
          note: combinedLogs
            .map((l) =>
              l.entryType === 'New Bill'
                ? `Bill +₹${l.amount} on ${l.date}`
                : `Paid ₹${l.amount} (${l.mode}) on ${l.date}`
            )
            .join(' | '),
        };
        updated[existingIdx] = mergedEntry;
        syncWholesalerToCloud(mergedEntry);
        return updated;
      } else {
        const newEntry: WholesalerEntry = {
          id: Date.now().toString(),
          dealerName: cleanDealer,
          date: dateStr,
          billAmount: billAmt,
          paidAmount: paidAmt,
          note:
            noteText ||
            newLogs
              .map((l) =>
                l.entryType === 'New Bill'
                  ? `Bill +₹${l.amount} on ${l.date}`
                  : `Paid ₹${l.amount} (${l.mode}) on ${l.date}`
              )
              .join(' | '),
          billPhoto: photoData || undefined,
          paymentHistory: newLogs,
        };
        syncWholesalerToCloud(newEntry);
        return [newEntry, ...prev];
      }
    });
  };

  const handleFinalizeBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (paymentMode === 'Udhaar' && customerName.trim().length < 2) {
      alert('Valid Customer Name (min 2 letters) is required for Udhaar bills!');
      return;
    }
    if (!isValidOptionalPhone(customerPhone)) {
      alert('Please enter a valid 10-digit Mobile Number or leave it blank.');
      return;
    }

    const todayIso = new Date().toISOString().split('T')[0];

    const updatedProducts = products.map((prod) => {
      const hasMatch = cart.some((c) => c.productId === prod.id);
      if (!hasMatch) return prod;
      const updatedProd = {
        ...prod,
        variants: prod.variants.map((v) => {
          const cartMatch = cart.find((c) => c.productId === prod.id && c.variantId === v.id);
          if (cartMatch) {
            return { ...v, stock: Math.max(0, v.stock - cartMatch.qty), lastSoldDate: todayIso };
          }
          return v;
        }),
      };
      syncProductToCloud(updatedProd);
      return updatedProd;
    });
    setProducts(updatedProducts);

    if (paymentMode === 'Udhaar') {
      addOrUpdateCustomerUdhaar(customerName, customerPhone, cartTotal);
    }

    const totalProfit = cart.reduce(
      (sum, item) => sum + (item.sellingPrice - item.purchasePrice) * item.qty,
      0
    );

    const newBill: Bill = {
      id: `BILL-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
      isoDate: todayIso,
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim(),
      items: [...cart],
      totalAmount: cartTotal,
      totalProfit,
      paymentMode,
    };

    setBills([newBill, ...bills]);
    syncBillToCloud(newBill);
    setCart([]);
    setShowCheckoutModal(false);
    setCompletedBill(newBill);
    setCustomerName('');
    setCustomerPhone('');
  };

  // --- PARTIAL ITEM RETURN MODAL ---
  const openPartialReturnModal = (bill: Bill) => {
    setReturnTargetBill(bill);
    const initial: Record<number, number> = {};
    bill.items.forEach((_, idx) => {
      initial[idx] = 0;
    });
    setReturnSelections(initial);
  };

  const handleConfirmPartialReturn = () => {
    if (!returnTargetBill) return;
    let totalReturnAmt = 0;
    let totalReturnProfit = 0;
    let anySelected = false;

    const updatedItems = returnTargetBill.items.map((item, idx) => {
      const returnNow = returnSelections[idx] || 0;
      if (returnNow > 0) {
        anySelected = true;
        totalReturnAmt += item.sellingPrice * returnNow;
        totalReturnProfit += (item.sellingPrice - item.purchasePrice) * returnNow;
      }
      return {
        ...item,
        returnedQty: (item.returnedQty || 0) + returnNow,
      };
    });

    if (!anySelected) {
      alert('Please select at least 1 item quantity to return.');
      return;
    }

    const restoredProducts = products.map((prod) => {
      const hasMatch = returnTargetBill.items.some((i, idx) => i.productId === prod.id && (returnSelections[idx] || 0) > 0);
      if (!hasMatch) return prod;
      const updatedProd = {
        ...prod,
        variants: prod.variants.map((v) => {
          let addQty = 0;
          returnTargetBill.items.forEach((item, idx) => {
            if (item.productId === prod.id && item.variantId === v.id) {
              addQty += returnSelections[idx] || 0;
            }
          });
          if (addQty > 0) return { ...v, stock: v.stock + addQty };
          return v;
        }),
      };
      syncProductToCloud(updatedProd);
      return updatedProd;
    });
    setProducts(restoredProducts);

    if (returnTargetBill.paymentMode === 'Udhaar') {
      addOrUpdateCustomerUdhaar(returnTargetBill.customerName, returnTargetBill.customerPhone, -totalReturnAmt);
    }

    const allReturned = updatedItems.every((i) => (i.returnedQty || 0) >= i.qty);
    const updatedBill: Bill = {
      ...returnTargetBill,
      items: updatedItems,
      totalAmount: Math.max(0, returnTargetBill.totalAmount - totalReturnAmt),
      totalProfit: returnTargetBill.totalProfit - totalReturnProfit,
      returned: allReturned,
    };

    setBills(bills.map((b) => (b.id === updatedBill.id ? updatedBill : b)));
    syncBillToCloud(updatedBill);
    setReturnTargetBill(null);
    alert(`₹${totalReturnAmt} items returned & stock updated!`);
  };

  // --- AI FEATURE 1: BOLKAR HISAAB (ENGLISH OUTPUT) ---
  const startVoiceRecording = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Direct mic is not supported in this browser. Type below and click "Check".');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'hi-IN';
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    setIsListening(true);
    let finalSpoken = '';

    recognition.onresult = (event: any) => {
      let current = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        current += event.results[i][0].transcript;
      }
      setVoiceTranscript(current);
      if (event.results[event.results.length - 1].isFinal) {
        finalSpoken = current;
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      const textToProcess = finalSpoken || voiceTranscript;
      if (textToProcess.trim()) {
        parseVoiceWithGemini(textToProcess);
      }
    };

    recognition.onerror = (e: any) => {
      setIsListening(false);
      if (e.error === 'not-allowed') {
        alert('Mic permission is blocked in browser settings. Please allow microphone access.');
      } else {
        alert(`Mic Error (${e.error}): Tap mic again or type below.`);
      }
    };

    recognition.start();
  };

  const parseVoiceWithGemini = async (spokenText: string) => {
    if (!spokenText.trim()) return;
    setVoiceLoading(true);
    setVoiceParsed(null);
    setVoiceNote('');

    const inventoryContext = products
      .map((p) => `${p.name} (${p.variants.map((v) => `${v.label} ₹${v.sellingPrice}`).join(', ')})`)
      .join('; ');

    const prompt = `Parse this Indian shopkeeper Hindi/Hinglish voice note into strict English JSON.
CRITICAL RULE: Even if the input is in Hindi Devanagari script (like "राहुल के 250 उधार लिख दो"), transliterate and output "name" and "variantLabel" STRICTLY in English Roman alphabet (e.g. "Rahul", NOT "राहुल").
Text: "${spokenText}"
Inventory: [${inventoryContext}]
Return JSON: {"type": "udhaar" | "sale" | "expense", "name": "English customer or item or expense name", "variantLabel": "English size if mentioned else empty", "qty": 1, "amount": number}`;

    try {
      const parsed = await callSecureAI([{ text: prompt }]);
      let englishName = String(parsed.name || '');
      if (/[\u0900-\u097F]/.test(englishName)) {
        englishName = transliterateDevanagariToEnglish(englishName);
      }
      setVoiceParsed({
        type: parsed.type || 'udhaar',
        name: englishName || 'Customer',
        variantLabel: String(parsed.variantLabel || ''),
        qty: Math.max(1, Number(parsed.qty) || 1),
        amount: Math.max(0, Number(parsed.amount) || 0),
        rawText: spokenText,
      });
    } catch {
      const fallback = offlineFallbackParse(spokenText);
      setVoiceParsed(fallback);
      setVoiceNote('Filled using Smart Offline mode in English, please verify before saving.');
    } finally {
      setVoiceLoading(false);
    }
  };

  const confirmAndSaveVoiceEntry = () => {
    if (!voiceParsed) return;
    if (!voiceParsed.name.trim() || voiceParsed.amount <= 0) {
      alert('Please enter a valid English Name and positive Amount.');
      return;
    }
    const todayIso = new Date().toISOString().split('T')[0];

    if (voiceParsed.type === 'udhaar') {
      addOrUpdateCustomerUdhaar(voiceParsed.name.trim(), '', voiceParsed.amount);
      alert(`✓ Saved ₹${voiceParsed.amount} Udhaar for ${voiceParsed.name.trim()}!`);
    } else if (voiceParsed.type === 'expense') {
      const newExp: ExpenseItem = {
        id: Date.now().toString(),
        date: new Date().toLocaleDateString('en-IN'),
        isoDate: todayIso,
        title: voiceParsed.name.trim() || 'Shop Expense',
        amount: voiceParsed.amount,
      };
      setExpenses([newExp, ...expenses]);
      syncExpenseToCloud(newExp);
      alert(`✓ Saved ₹${voiceParsed.amount} Expense!`);
    } else if (voiceParsed.type === 'sale') {
      let matchedProdId = 'voice-sale';
      let matchedVarId = 'direct';
      let purchasePrice = 0;

      const updatedProducts = products.map((p) => {
        if (p.name.toLowerCase().includes(voiceParsed.name.toLowerCase())) {
          matchedProdId = p.id;
          const updatedP = {
            ...p,
            variants: p.variants.map((v) => {
              if (!voiceParsed.variantLabel || v.label.toLowerCase().includes(voiceParsed.variantLabel.toLowerCase())) {
                matchedVarId = v.id;
                purchasePrice = v.purchasePrice;
                return { ...v, stock: Math.max(0, v.stock - voiceParsed.qty), lastSoldDate: todayIso };
              }
              return v;
            }),
          };
          syncProductToCloud(updatedP);
          return updatedP;
        }
        return p;
      });
      setProducts(updatedProducts);

      const newBill: Bill = {
        id: `BILL-${Math.floor(1000 + Math.random() * 9000)}`,
        date: new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
        isoDate: todayIso,
        customerName: 'Voice Sale',
        customerPhone: '',
        items: [
          {
            productId: matchedProdId,
            productName: voiceParsed.name.trim(),
            variantId: matchedVarId,
            variantLabel: voiceParsed.variantLabel || 'Standard',
            purchasePrice,
            sellingPrice: voiceParsed.amount / (voiceParsed.qty || 1),
            qty: voiceParsed.qty || 1,
          },
        ],
        totalAmount: voiceParsed.amount,
        totalProfit: voiceParsed.amount - purchasePrice * (voiceParsed.qty || 1),
        paymentMode: 'Cash',
      };
      setBills([newBill, ...bills]);
      syncBillToCloud(newBill);
      alert(`✓ ₹${voiceParsed.amount} Cash Sale & Stock updated!`);
    }

    setVoiceParsed(null);
    setVoiceTranscript('');
    setShowVoiceModal(false);
  };

  // --- AI FEATURE 2: BILL / INVOICE SCAN ---
  const handleOcrBillUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    compressImage(file, 700, async (base64DataUrl) => {
      setOcrPhotoBase64(base64DataUrl);
      setOcrLoading(true);
      setOcrItems([]);

      const base64Pure = base64DataUrl.split(',')[1];
      const prompt = `Extract all items from this Indian wholesale shop bill into English JSON:
{"dealerName": "Dealer name in English", "items": [{"name": "Item name in English", "variantLabel": "Size or Standard", "qty": 1, "purchasePrice": 100}]}`;

      try {
        const parsed = await callSecureAI([
          { text: prompt },
          { inline_data: { mime_type: 'image/jpeg', data: base64Pure } },
        ]);

        setOcrDealerName(parsed.dealerName || 'Wholesaler');
        const mappedItems: ScannedBillItem[] = (parsed.items || []).map((item: any) => {
          let oldPrice: number | null = null;
          let existingSellPrice = Math.round(Number(item.purchasePrice) * 1.25);

          const existingProd = products.find((p) =>
            p.name.toLowerCase().includes(String(item.name).toLowerCase())
          );
          if (existingProd) {
            const existingVar =
              existingProd.variants.find((v) =>
                v.label.toLowerCase().includes(String(item.variantLabel).toLowerCase())
              ) || existingProd.variants[0];
            if (existingVar) {
              oldPrice = existingVar.purchasePrice;
              existingSellPrice = existingVar.sellingPrice;
            }
          }

          return {
            name: item.name || 'Item',
            variantLabel: item.variantLabel || 'Standard',
            qty: Math.max(1, Number(item.qty) || 1),
            newPurchasePrice: Math.max(0, Number(item.purchasePrice) || 0),
            sellingPrice: existingSellPrice,
            oldPurchasePrice: oldPrice,
            addToStock: true,
          };
        });

        setOcrItems(mappedItems);
      } catch (err: any) {
        alert(`Bill Scan Error: ${err?.message || 'Please check your internet connection'}`);
      } finally {
        setOcrLoading(false);
      }
    });
  };

  const handleSaveOcrBillAndStock = () => {
    if (!ocrDealerName.trim()) {
      alert('Please enter Wholesaler / Dealer Name.');
      return;
    }
    const totalBillAmt = ocrItems.reduce((s, i) => s + i.newPurchasePrice * i.qty, 0);
    const todayIso = new Date().toISOString().split('T')[0];

    addOrMergeWholesalerBill(
      ocrDealerName.trim(),
      todayIso,
      totalBillAmt,
      0,
      `AI Scanned Bill (${ocrItems.length} items)`,
      ocrPhotoBase64 || undefined
    );

    let updatedProducts = [...products];
    ocrItems.forEach((scanned) => {
      if (!scanned.addToStock) return;
      const prodIdx = updatedProducts.findIndex(
        (p) => p.name.toLowerCase() === scanned.name.trim().toLowerCase()
      );
      if (prodIdx > -1) {
        const varIdx = updatedProducts[prodIdx].variants.findIndex(
          (v) => v.label.toLowerCase() === scanned.variantLabel.trim().toLowerCase()
        );
        if (varIdx > -1) {
          updatedProducts[prodIdx].variants[varIdx].stock += scanned.qty;
          updatedProducts[prodIdx].variants[varIdx].purchasePrice = scanned.newPurchasePrice;
          updatedProducts[prodIdx].variants[varIdx].sellingPrice = scanned.sellingPrice;
        } else {
          updatedProducts[prodIdx].variants.push({
            id: `${Date.now()}-${Math.random()}`,
            label: scanned.variantLabel,
            purchasePrice: scanned.newPurchasePrice,
            sellingPrice: scanned.sellingPrice,
            stock: scanned.qty,
            lowStockLimit: 2,
            deadStockDays: 60,
            lastSoldDate: todayIso,
          });
        }
        syncProductToCloud(updatedProducts[prodIdx]);
      } else {
        const newP: Product = {
          id: `${Date.now()}-${Math.random()}`,
          name: scanned.name.trim(),
          category: shop?.shopType || 'General',
          variants: [
            {
              id: `${Date.now()}-${Math.random()}`,
              label: scanned.variantLabel,
              purchasePrice: scanned.newPurchasePrice,
              sellingPrice: scanned.sellingPrice,
              stock: scanned.qty,
              lowStockLimit: 2,
              deadStockDays: 60,
              lastSoldDate: todayIso,
            },
          ],
        };
        updatedProducts.unshift(newP);
        syncProductToCloud(newP);
      }
    });

    setProducts(updatedProducts);
    setShowOcrModal(false);
    setOcrItems([]);
    setOcrPhotoBase64('');
    alert('✓ Wholesaler Bill and Stock saved!');
  };

  // --- SHARE HELPERS ---
  const getReceiptText = (bill: Bill) => {
    const itemsList = bill.items
      .map((i) => `• ${i.productName} (${i.variantLabel}) x${i.qty - (i.returnedQty || 0)} = ₹${i.sellingPrice * (i.qty - (i.returnedQty || 0))}`)
      .join('\n');
    return `*${shop?.shopName}*\nBill No: ${bill.id} (${bill.date})\nCustomer: ${bill.customerName}\n------------------\n${itemsList}\n------------------\n*Total: ₹${bill.totalAmount}* (${bill.paymentMode})\nThank you for shopping with us!`;
  };

  const shareOnWhatsApp = (bill: Bill) => {
    const text = encodeURIComponent(getReceiptText(bill));
    const phone = bill.customerPhone ? `91${bill.customerPhone.replace(/\D/g, '').slice(-10)}` : '';
    window.open(`https://wa.me/${phone}?text=${text}`, '_blank');
  };

  const shareOnSMS = (bill: Bill) => {
    const text = encodeURIComponent(getReceiptText(bill).replace(/\*/g, ''));
    window.open(`sms:${bill.customerPhone || ''}?body=${text}`, '_self');
  };

  const sendUdhaarReminder = (u: CustomerUdhaar, channel: 'wa' | 'sms') => {
    const upiPart = shop?.upiId
      ? `\nPay via UPI: upi://pay?pa=${shop.upiId}&pn=${encodeURIComponent(shop.shopName)}&am=${u.balance}`
      : '';
    const msg = `Namaste ${u.name}, your pending Udhaar balance at ${shop?.shopName} is ₹${u.balance}. Please settle at your earliest convenience.${upiPart}`;
    if (channel === 'wa') {
      const phone = u.phone ? `91${u.phone.replace(/\D/g, '').slice(-10)}` : '';
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
    } else {
      window.open(`sms:${u.phone || ''}?body=${encodeURIComponent(msg)}`, '_self');
    }
  };

  const handleManualUdhaarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (uName.trim().length < 2) {
      alert('Please enter a valid Customer Name (minimum 2 characters).');
      return;
    }
    if (!isValidOptionalPhone(uPhone)) {
      alert('Please enter a valid 10-digit Mobile Number or leave it blank.');
      return;
    }
    const amt = Number(uAmount);
    if (!amt || amt <= 0) {
      alert('Please enter a valid Udhaar amount greater than ₹0.');
      return;
    }
    addOrUpdateCustomerUdhaar(uName, uPhone, amt);
    setUName('');
    setUPhone('');
    setUAmount('');
    setShowAddUdhaarModal(false);
  };

  const handleSettleUdhaar = (u: CustomerUdhaar) => {
    const paidStr = prompt(`How much did ${u.name} (Pending: ₹${u.balance}) pay?`, String(u.balance));
    if (paidStr === null) return;
    const paid = Number(paidStr);
    if (!paid || paid <= 0 || paid > u.balance) {
      alert(`Please enter a valid amount between ₹1 and ₹${u.balance}.`);
      return;
    }
    addOrUpdateCustomerUdhaar(u.name, u.phone, -paid);

    const todayIso = new Date().toISOString().split('T')[0];
    const colRecord: UdhaarCollectionRecord = {
      id: Date.now().toString(),
      isoDate: todayIso,
      customerName: u.name,
      amount: paid,
    };
    setUdhaarCollections((prev) => [colRecord, ...prev]);

    syncExpenseToCloud({
      id: colRecord.id,
      date: new Date().toLocaleDateString('en-IN'),
      isoDate: todayIso,
      title: `__UDHAAR_COLLECTION__:${u.name}`,
      amount: paid,
    });
  };

  const handleAddWholesalerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (wDealerName.trim().length < 2) {
      alert('Please enter a valid Wholesaler / Agency Name.');
      return;
    }
    const billAmt = Number(wBillAmt);
    const paidAmt = Number(wPaidAmt) || 0;
    if (!billAmt || billAmt <= 0) {
      alert('Total Bill amount must be greater than ₹0.');
      return;
    }
    if (paidAmt < 0 || paidAmt > billAmt) {
      alert('Paid Now amount cannot be negative or greater than Total Bill.');
      return;
    }

    addOrMergeWholesalerBill(wDealerName, wDate, billAmt, paidAmt, wNote.trim(), wPhoto || undefined);
    setWDealerName('');
    setWBillAmt('');
    setWPaidAmt('');
    setWNote('');
    setWPhoto('');
    setShowAddWholesalerModal(false);
  };

  // --- WHOLESALER PAYMENT JAMA WITH STRUCTURED HISTORY ---
  const handleConfirmWholesalerPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payWholesalerTarget) return;
    const amt = Number(wPayInput);
    const pending = Math.max(0, payWholesalerTarget.billAmount - payWholesalerTarget.paidAmount);
    if (!amt || amt <= 0 || amt > pending) {
      alert(`Please enter a valid amount between ₹1 and ₹${pending}.`);
      return;
    }

    const todayStr = new Date().toLocaleDateString('en-IN');
    const existingLogs =
      payWholesalerTarget.paymentHistory && payWholesalerTarget.paymentHistory.length > 0
        ? payWholesalerTarget.paymentHistory
        : parseWholesalerNoteHistory(payWholesalerTarget.note);

    const newLog: WholesalerPaymentLog = {
      id: Date.now().toString(),
      date: todayStr,
      amount: amt,
      mode: wPayMode,
      entryType: 'Payment',
    };
    const updatedLogs = [...existingLogs, newLog];

    const updatedEntry: WholesalerEntry = {
      ...payWholesalerTarget,
      paidAmount: payWholesalerTarget.paidAmount + amt,
      note: updatedLogs
        .map((l) =>
          l.entryType === 'New Bill'
            ? `Bill +₹${l.amount} on ${l.date}`
            : `Paid ₹${l.amount} (${l.mode}) on ${l.date}`
        )
        .join(' | '),
      paymentHistory: updatedLogs,
    };

    setWholesalers((prev) => prev.map((w) => (w.id === updatedEntry.id ? updatedEntry : w)));
    syncWholesalerToCloud(updatedEntry);
    setPayWholesalerTarget(null);
    setWPayInput('');
  };

  const handleAddExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (expTitle.trim().length < 2) {
      alert('Please enter a valid Expense Title.');
      return;
    }
    const amt = Number(expAmount);
    if (!amt || amt <= 0) {
      alert('Please enter a valid Expense Amount greater than ₹0.');
      return;
    }
    const todayIso = new Date().toISOString().split('T')[0];
    const newExp: ExpenseItem = {
      id: Date.now().toString(),
      date: new Date().toLocaleDateString('en-IN'),
      isoDate: todayIso,
      title: expTitle.trim(),
      amount: amt,
    };
    setExpenses([newExp, ...expenses]);
    syncExpenseToCloud(newExp);
    setExpTitle('');
    setExpAmount('');
    setShowExpenseModal(false);
  };

  const lowStockAlerts: { productName: string; variantLabel: string; stock: number }[] = [];
  const deadStockItems: { productName: string; variantLabel: string; stock: number; days: number }[] = [];

  products.forEach((p) => {
    p.variants.forEach((v) => {
      if (v.stock <= v.lowStockLimit) {
        lowStockAlerts.push({ productName: p.name, variantLabel: v.label, stock: v.stock });
      }
      const diffDays = Math.floor((Date.now() - new Date(v.lastSoldDate).getTime()) / (1000 * 60 * 60 * 24));
      const threshold = v.deadStockDays || 60;
      if (diffDays >= threshold && v.stock > 0) {
        deadStockItems.push({ productName: p.name, variantLabel: v.label, stock: v.stock, days: diffDays });
      }
    });
  });

  // --- ACCURATE GALLA ---
  const todayIso = new Date().toISOString().split('T')[0];
  const todaysBills = bills.filter((b) => b.isoDate === todayIso && !b.returned && b.totalAmount > 0);
  const todayCash = todaysBills.filter((b) => b.paymentMode === 'Cash').reduce((s, b) => s + b.totalAmount, 0);
  const todayUPI = todaysBills.filter((b) => b.paymentMode === 'UPI').reduce((s, b) => s + b.totalAmount, 0);
  const todayUdhaar = todaysBills.filter((b) => b.paymentMode === 'Udhaar').reduce((s, b) => s + b.totalAmount, 0);
  const todayTotalSales = todayCash + todayUPI + todayUdhaar;
  const todayGrossProfit = todaysBills.reduce((s, b) => s + b.totalProfit, 0);
  const todaysExpenses = expenses.filter((e) => e.isoDate === todayIso);
  const todayExpenseTotal = todaysExpenses.reduce((s, e) => s + e.amount, 0);
  const todayNetProfit = todayGrossProfit - todayExpenseTotal;

  const todayUdhaarCollected = udhaarCollections
    .filter((c) => c.isoDate === todayIso)
    .reduce((sum, c) => sum + c.amount, 0);

  // --- LOGIN / SHOP SETUP SCREEN ---
  if (!shop) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
        <div className="bg-white w-full max-w-md rounded-2xl shadow-lg p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 p-3 rounded-xl text-white">
              <Store className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-800">Apni Dukaan</h1>
            </div>
          </div>

          <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className={`py-2 rounded-lg text-xs font-bold ${
                authMode === 'register' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              Create New Shop
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={`py-2 rounded-lg text-xs font-bold ${
                authMode === 'login' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              Existing Shop Login
            </button>
          </div>

          {authMode === 'login' ? (
            <form onSubmit={handleExistingShopLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  10-Digit Mobile Number or Valid Email ID *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 9876543210 or shop@gmail.com"
                  value={loginIdInput}
                  onChange={(e) => setLoginIdInput(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-indigo-600"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-md"
              >
                {authLoading ? 'Opening Shop...' : 'Start My Digital Shop →'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSaveShop} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  10-Digit Mobile Number or Valid Email *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 9876543210 or shop@gmail.com"
                  value={loginIdInput}
                  onChange={(e) => setLoginIdInput(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Shop / Business Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MKR Collection"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Business Category *</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Footwear', 'Clothing', 'Kirana', 'General'] as const).map((type) => (
                    <button
                      type="button"
                      key={type}
                      onClick={() => setShopType(type)}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border text-left ${
                        shopType === type
                          ? 'bg-indigo-50 border-indigo-600 text-indigo-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {type === 'Footwear' && 'Footwear / Shoes'}
                      {type === 'Clothing' && 'Clothing / Garments'}
                      {type === 'Kirana' && 'Grocery / Kirana'}
                      {type === 'General' && 'General Store'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">UPI ID (Dynamic QR)</label>
                  <input
                    type="text"
                    placeholder="9876543210@ybl"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">4-Digit Security PIN *</label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    pattern="\d{4}"
                    placeholder="1234"
                    value={ownerPin}
                    onChange={(e) => setOwnerPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-md"
              >
                {authLoading ? 'Creating Account...' : 'Start My Digital Shop →'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const filteredStockProducts = products.filter((p) => {
    if (!matchesSmartQuery(p, searchQuery)) return false;
    if (filterMode === 'low') return p.variants.some((v) => v.stock <= v.lowStockLimit);
    if (filterMode === 'dead') {
      return p.variants.some((v) => {
        const diffDays = Math.floor((Date.now() - new Date(v.lastSoldDate).getTime()) / (1000 * 60 * 60 * 24));
        return diffDays >= (v.deadStockDays || 60) && v.stock > 0;
      });
    }
    return true;
  });

  const billingProducts = products.filter((p) => matchesSmartQuery(p, billSearch));

  const filteredPastBills = bills.filter(
    (b) =>
      b.id.toLowerCase().includes(pastBillSearch.toLowerCase()) ||
      b.customerName.toLowerCase().includes(pastBillSearch.toLowerCase()) ||
      b.customerPhone.includes(pastBillSearch) ||
      b.paymentMode.toLowerCase().includes(pastBillSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-100 pb-28 font-sans max-w-md mx-auto shadow-xl relative">
      {/* TOP HEADER */}
      <div className="bg-indigo-700 text-white p-4 rounded-b-2xl shadow">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <div className="bg-indigo-600/90 border border-indigo-400/40 p-2 rounded-xl text-white">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-lg text-white leading-tight">
                {shop.shopName}
              </div>
              <p className="text-xs text-indigo-200">
                {shop.shopType} • {isStaffMode ? 'Staff Mode' : 'Owner'}
              </p>
            </div>
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={() => {
                setPastBillSearch('');
                setShowPastBillsModal(true);
              }}
              className="text-xs bg-indigo-800 px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-white"
            >
              <Receipt className="w-3.5 h-3.5" /> Bills
            </button>
            <button
              onClick={toggleStaffMode}
              className={`text-xs px-2.5 py-1.5 rounded-lg flex items-center gap-1 font-bold ${
                isStaffMode ? 'bg-amber-500 text-slate-900' : 'bg-indigo-800 text-white'
              }`}
            >
              {isStaffMode ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            </button>
            {!isStaffMode && (
              <button
                onClick={handleLogout}
                className="text-xs bg-indigo-800 px-2.5 py-1.5 rounded-lg text-white"
                title="Logout / Switch Shop"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TAB 1: BILLING */}
      {activeTab === 'billing' && (
        <div className="p-3 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3" />
              <input
                type="text"
                placeholder="Search items..."
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-14 py-2 text-sm focus:outline-none"
              />
              {billSearch && (
                <button
                  type="button"
                  onClick={() => setBillSearch('')}
                  className="absolute right-8 text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => triggerVoiceSearch('billing')}
                className={`absolute right-2 p-1 rounded-lg transition ${
                  isBillSearchListening
                    ? 'bg-red-100 text-red-600 animate-pulse'
                    : 'text-indigo-600 hover:bg-indigo-50'
                }`}
                title="Speak item name to search"
              >
                <Mic className="w-4 h-4" />
              </button>
            </div>
            <button
              onClick={() => setShowDirectAmountModal(true)}
              className="bg-emerald-600 text-white font-bold px-3 py-2 rounded-xl text-xs shadow flex items-center gap-1 shrink-0"
            >
              <Plus className="w-4 h-4" /> Direct ₹
            </button>
          </div>

          {products.length === 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center">
              <p className="text-xs text-amber-800 font-semibold mb-2">
                Load sample items to test billing & stock:
              </p>
              <button
                onClick={loadDemoData}
                className="bg-amber-500 text-white font-bold py-2 px-4 rounded-xl text-xs inline-flex items-center gap-1"
              >
                <Sparkles className="w-4 h-4" /> Load Sample Items
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {billingProducts.map((product) => {
              const totalStock = product.variants.reduce((s, v) => s + v.stock, 0);
              const minPrice = Math.min(...product.variants.map((v) => v.sellingPrice));
              return (
                <button
                  key={product.id}
                  onClick={() => {
                    setRevealedCostKeys({});
                    setSelectedProductForVariant(product);
                  }}
                  className={`bg-white p-3 rounded-2xl shadow-sm border text-left transition flex flex-col justify-between ${
                    totalStock > 0 ? 'border-slate-100 hover:border-indigo-400' : 'border-red-100 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    {product.photo ? (
                      <img src={product.photo} alt={product.name} className="w-10 h-10 rounded-lg object-cover" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center text-sm shrink-0">
                        {product.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="overflow-hidden">
                      <p className="font-bold text-slate-800 text-xs truncate">{product.name}</p>
                      <p className="text-[10px] text-slate-400">{product.variants.length} Variants</p>
                    </div>
                  </div>
                  <div className="flex justify-between items-center pt-1.5 border-t border-slate-100">
                    <span className="text-xs font-bold text-indigo-700">₹{minPrice}+</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        totalStock > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {totalStock > 0 ? `${totalStock} left` : 'Out of Stock'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {cart.length > 0 && (
            <div className="bg-white rounded-2xl p-3.5 shadow-md border border-indigo-100 space-y-2.5">
              <div className="flex justify-between items-center border-b pb-2">
                <h3 className="font-bold text-sm text-slate-800 flex items-center gap-1.5">
                  <ShoppingCart className="w-4 h-4 text-indigo-600" /> Current Bill ({cart.length})
                </h3>
                <button
                  onClick={() => {
                    setCart([]);
                    setRevealedCostKeys({});
                  }}
                  className="text-xs text-red-500 font-semibold"
                >
                  Clear All
                </button>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto">
                {cart.map((item, idx) => {
                  const peekKey = `cart-${item.productId}-${item.variantId}`;
                  const isCostVisible = !!revealedCostKeys[peekKey];
                  const maxStock = item.isCustom ? 9999 : getAvailableStock(item.productId, item.variantId);
                  return (
                    <div key={idx} className="bg-slate-50 p-2 rounded-xl text-xs space-y-1">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-1.5">
                          <div>
                            <p className="font-bold text-slate-800">{item.productName}</p>
                            <p className="text-[11px] text-slate-500">
                              {item.variantLabel} • ₹{item.sellingPrice}
                            </p>
                          </div>
                          {!item.isCustom && (
                            <button
                              type="button"
                              onClick={() => handleToggleCostPeek(peekKey)}
                              className="p-1 rounded-md bg-white border border-slate-200 text-slate-500 hover:text-indigo-600"
                              title="Secret Cost Rate Peek (PIN Protected)"
                            >
                              {isCostVisible ? <EyeOff className="w-3.5 h-3.5 text-indigo-600" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => updateCartQty(idx, -1)} className="w-6 h-6 rounded-lg bg-white border font-bold">-</button>
                          <span className="font-bold w-4 text-center">{item.qty}</span>
                          <button
                            onClick={() => updateCartQty(idx, 1)}
                            disabled={item.qty >= maxStock}
                            className={`w-6 h-6 rounded-lg bg-white border font-bold ${
                              item.qty >= maxStock ? 'opacity-40 cursor-not-allowed' : ''
                            }`}
                          >
                            +
                          </button>
                          <span className="font-bold text-slate-800 w-12 text-right">₹{item.sellingPrice * item.qty}</span>
                        </div>
                      </div>
                      {isCostVisible && (
                        <div className="bg-indigo-50 border border-indigo-200 rounded-lg px-2 py-1 text-[10px] font-bold text-indigo-900 flex justify-between">
                          <span>Cost Rate: ₹{item.purchasePrice}</span>
                          <span>Margin: ₹{item.sellingPrice - item.purchasePrice}/pc</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                onClick={() => {
                  setRevealedCostKeys({});
                  setShowCheckoutModal(true);
                }}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow flex justify-between items-center px-4"
              >
                <span>Generate Bill (Checkout)</span>
                <span className="text-base">₹{cartTotal} →</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: STOCK */}
      {activeTab === 'stock' && (
        <div className="space-y-3">
          {lowStockAlerts.length > 0 && (
            <div className="mx-3 mt-3 bg-red-50 border border-red-200 rounded-xl p-3">
              <div className="flex items-center gap-2 text-red-700 font-bold text-xs mb-1">
                <AlertTriangle className="w-4 h-4" />
                <span>Low Stock Alert ({lowStockAlerts.length} Variants Low)</span>
              </div>
              <div className="space-y-1 max-h-20 overflow-y-auto">
                {lowStockAlerts.map((a, i) => (
                  <p key={i} className="text-xs text-red-600">
                    • <b>{a.productName}</b> ({a.variantLabel}) has only <b>{a.stock} left</b>!
                  </p>
                ))}
              </div>
            </div>
          )}

          <div className="px-3 pt-2 flex gap-2">
            <button
              onClick={openAddProduct}
              className="flex-1 bg-indigo-600 text-white font-bold py-2.5 px-4 rounded-xl shadow flex items-center justify-center gap-2 text-sm"
            >
              <Plus className="w-4 h-4" /> Add New Stock
            </button>
          </div>

          <div className="px-3 space-y-2">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3" />
              <input
                type="text"
                placeholder="Search stock..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-14 py-2 text-sm focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-8 text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => triggerVoiceSearch('stock')}
                className={`absolute right-2 p-1 rounded-lg transition ${
                  isStockSearchListening
                    ? 'bg-red-100 text-red-600 animate-pulse'
                    : 'text-indigo-600 hover:bg-indigo-50'
                }`}
                title="Speak item name to search stock"
              >
                <Mic className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-1.5 text-xs font-semibold">
              <button
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1.5 rounded-lg ${filterMode === 'all' ? 'bg-slate-800 text-white' : 'bg-white text-slate-600'}`}
              >
                All ({products.length})
              </button>
              <button
                onClick={() => setFilterMode('low')}
                className={`px-3 py-1.5 rounded-lg ${filterMode === 'low' ? 'bg-red-600 text-white' : 'bg-white text-red-600'}`}
              >
                Low Stock ({lowStockAlerts.length})
              </button>
              <button
                onClick={() => setFilterMode('dead')}
                className={`px-3 py-1.5 rounded-lg ${filterMode === 'dead' ? 'bg-amber-600 text-white' : 'bg-white text-amber-700'}`}
              >
                Dead Stock ({deadStockItems.length})
              </button>
            </div>
          </div>

          <div className="px-3 space-y-3">
            {filteredStockProducts.map((product) => (
              <div key={product.id} className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-100">
                <div className="flex gap-3">
                  {product.photo ? (
                    <img src={product.photo} alt={product.name} className="w-14 h-14 rounded-xl object-cover border" />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-lg">
                      {product.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-bold text-slate-800 text-sm">{product.name}</h3>
                        <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                          {product.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditProduct(product)}
                          className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1"
                          title="Edit Rates or Add Stock"
                        >
                          <Edit3 className="w-3 h-3" /> +Stock
                        </button>
                        {!isStaffMode && (
                          <button onClick={() => deleteProduct(product.id)} className="text-slate-400 hover:text-red-500 p-1">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-2">
                  {product.variants.map((v) => {
                    const isLow = v.stock <= v.lowStockLimit;
                    return (
                      <div
                        key={v.id}
                        className={`p-2 rounded-xl border text-xs flex justify-between items-center ${
                          isLow ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div>
                          <p className="font-bold text-slate-800">{v.label}</p>
                          <p className="text-[11px] text-slate-500">₹{v.sellingPrice}</p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-lg font-bold ${
                            v.stock === 0
                              ? 'bg-red-700 text-white'
                              : isLow
                              ? 'bg-red-600 text-white'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {v.stock === 0 ? 'Out' : `${v.stock} pcs`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: KHATA */}
      {activeTab === 'khata' && (
        <div className="p-3 space-y-3">
          <div className="grid grid-cols-2 bg-white p-1 rounded-xl border">
            <button
              onClick={() => setKhataSubTab('customer')}
              className={`py-2 rounded-lg text-xs font-bold ${
                khataSubTab === 'customer' ? 'bg-indigo-600 text-white' : 'text-slate-600'
              }`}
            >
              Customer Udhaar
            </button>
            <button
              disabled={isStaffMode}
              onClick={() => setKhataSubTab('wholesaler')}
              className={`py-2 rounded-lg text-xs font-bold ${
                khataSubTab === 'wholesaler'
                  ? 'bg-indigo-600 text-white'
                  : isStaffMode
                  ? 'text-slate-300 cursor-not-allowed'
                  : 'text-slate-600'
              }`}
            >
              Wholesaler Khata {isStaffMode && '(Locked)'}
            </button>
          </div>

          {khataSubTab === 'customer' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <p className="text-[11px] text-amber-800 font-semibold">Total Market Pending:</p>
                  <p className="text-lg font-extrabold text-amber-900">
                    ₹{udhaarList.reduce((s, u) => s + u.balance, 0)}
                  </p>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  <p className="text-[11px] text-emerald-800 font-semibold">Today's Collection:</p>
                  <p className="text-lg font-extrabold text-emerald-900">₹{todayUdhaarCollected}</p>
                </div>
              </div>

              <button
                onClick={() => setShowAddUdhaarModal(true)}
                className="w-full bg-amber-600 text-white font-bold px-3 py-2.5 rounded-xl text-xs shadow flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" /> Add Customer Udhaar
              </button>

              {udhaarList.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8 bg-white rounded-2xl">
                  No pending customer Udhaar.
                </p>
              ) : (
                udhaarList.map((u) => (
                  <div key={u.id} className="bg-white p-3.5 rounded-2xl shadow-sm border space-y-2.5">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-sm text-slate-800">{u.name}</h4>
                        <p className="text-[11px] text-slate-500">
                          {u.phone || 'No Phone'} • Updated: {u.lastUpdated}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-base font-extrabold text-red-600">₹{u.balance}</span>
                        <p className="text-[10px] text-slate-400">Pending</p>
                      </div>
                    </div>

                    <div className="flex gap-1.5 pt-2 border-t">
                      <button
                        onClick={() => sendUdhaarReminder(u, 'wa')}
                        className="flex-1 bg-green-600 text-white py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1"
                      >
                        <Send className="w-3 h-3" /> WhatsApp
                      </button>
                      <button
                        onClick={() => sendUdhaarReminder(u, 'sms')}
                        className="flex-1 bg-blue-600 text-white py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1"
                      >
                        <MessageSquare className="w-3 h-3" /> SMS
                      </button>
                      <button
                        onClick={() => handleSettleUdhaar(u)}
                        className="flex-1 bg-emerald-100 text-emerald-800 py-1.5 rounded-lg text-[11px] font-bold"
                      >
                        ✓ Receive Payment
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {khataSubTab === 'wholesaler' && !isStaffMode && (
            <div className="space-y-3">
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 space-y-2.5">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-[11px] text-indigo-800 font-semibold">Total Payable to Dealers:</p>
                    <p className="text-xl font-extrabold text-indigo-900">
                      ₹{wholesalers.reduce((s, w) => s + Math.max(0, w.billAmount - w.paidAmount), 0)}
                    </p>
                  </div>
                  <button
                    onClick={() => setShowAddWholesalerModal(true)}
                    className="bg-white border border-indigo-200 text-indigo-700 font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Manual Bill
                  </button>
                </div>

                <button
                  onClick={() => setShowOcrModal(true)}
                  className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-bold py-2.5 px-4 rounded-xl shadow flex items-center justify-center gap-2 text-xs"
                >
                  <ScanLine className="w-4 h-4" /> AI Invoice Scan (Auto Stock + Rate Alert)
                </button>
              </div>

              {wholesalers.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8 bg-white rounded-2xl">
                  No wholesaler bills added yet.
                </p>
              ) : (
                wholesalers.map((w) => {
                  const pending = Math.max(0, w.billAmount - w.paidAmount);
                  const logsCount =
                    w.paymentHistory && w.paymentHistory.length > 0
                      ? w.paymentHistory.length
                      : parseWholesalerNoteHistory(w.note).length;

                  return (
                    <div key={w.id} className="bg-white p-3.5 rounded-2xl shadow-sm border space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-bold text-sm text-slate-800">{w.dealerName}</h4>
                          <p className="text-[11px] text-slate-500">Updated: {w.date}</p>
                        </div>
                        <div className="text-right text-xs">
                          <p className="text-slate-500">Bill: ₹{w.billAmount}</p>
                          <p className="text-emerald-600 font-semibold">Paid: ₹{w.paidAmount}</p>
                          <p className="font-extrabold text-red-600">Due: ₹{pending}</p>
                        </div>
                      </div>

                      <div className="flex gap-1.5 pt-1.5 border-t">
                        {pending > 0 && (
                          <button
                            onClick={() => {
                              setPayWholesalerTarget(w);
                              setWPayInput(String(pending));
                              setWPayMode('Cash');
                            }}
                            className="flex-1 bg-emerald-600 text-white py-1.5 px-2 rounded-lg text-xs font-bold"
                          >
                            Pay Dealer (Jama)
                          </button>
                        )}
                        <button
                          onClick={() => setViewHistoryWholesaler(w)}
                          className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 py-1.5 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1"
                          title="View Payment & Bill History List"
                        >
                          <History className="w-3.5 h-3.5" /> ({logsCount})
                        </button>
                        {w.billPhoto && (
                          <button
                            onClick={() => setViewBillPhoto(w.billPhoto!)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 py-1.5 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1"
                            title="View Bill Photo"
                          >
                            <ImageIcon className="w-3.5 h-3.5 text-indigo-600" /> Photo
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: GALLA */}
      {activeTab === 'galla' && (
        <div className="p-3 space-y-3">
          {isStaffMode ? (
            <div className="bg-white rounded-2xl p-8 text-center space-y-2">
              <Lock className="w-10 h-10 text-amber-500 mx-auto" />
              <h3 className="font-bold text-slate-800">Daily Galla & Profit Locked</h3>
              <p className="text-xs text-slate-500">Only the shop owner (Owner PIN) can view today's profit.</p>
            </div>
          ) : (
            <>
              <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-4 rounded-2xl shadow">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-emerald-100 font-semibold">Today's Net Profit</span>
                  <TrendingUp className="w-5 h-5 text-emerald-200" />
                </div>
                <div className="text-3xl font-extrabold mt-1">
                  {todayNetProfit >= 0 ? `₹${todayNetProfit}` : `-₹${Math.abs(todayNetProfit)}`}
                </div>
                <p className="text-[11px] text-emerald-100 mt-1">
                  Gross Margin ₹{todayGrossProfit} − Today's Expenses ₹{todayExpenseTotal}
                </p>
              </div>

              <div className="bg-white p-3.5 rounded-2xl shadow-sm border space-y-2.5">
                <div className="flex justify-between items-center border-b pb-2">
                  <span className="font-bold text-sm text-slate-800">Today's Total Sales</span>
                  <span className="font-extrabold text-base text-indigo-700">₹{todayTotalSales}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-emerald-50 p-2 rounded-xl">
                    <p className="text-slate-500 text-[10px]">Cash Galla</p>
                    <p className="font-bold text-emerald-800 mt-0.5">₹{todayCash}</p>
                  </div>
                  <div className="bg-indigo-50 p-2 rounded-xl">
                    <p className="text-slate-500 text-[10px]">UPI Bank</p>
                    <p className="font-bold text-indigo-800 mt-0.5">₹{todayUPI}</p>
                  </div>
                  <div className="bg-amber-50 p-2 rounded-xl">
                    <p className="text-slate-500 text-[10px]">Udhaar Sales</p>
                    <p className="font-bold text-amber-800 mt-0.5">₹{todayUdhaar}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl shadow-sm border space-y-2.5">
                <div className="flex justify-between items-center">
                  <h4 className="font-bold text-sm text-slate-800">Today's Shop Expenses</h4>
                  <button
                    onClick={() => setShowExpenseModal(true)}
                    className="bg-red-50 text-red-600 font-bold px-2.5 py-1 rounded-lg text-xs flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Expense
                  </button>
                </div>

                {todaysExpenses.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">No expenses recorded today.</p>
                ) : (
                  <div className="space-y-1.5">
                    {todaysExpenses.map((exp) => (
                      <div key={exp.id} className="flex justify-between text-xs bg-slate-50 p-2 rounded-lg">
                        <span className="text-slate-700 font-medium">{exp.title}</span>
                        <span className="font-bold text-red-600">-₹{exp.amount}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* FLOATING BOLKAR HISAAB BUTTON */}
      <button
        onClick={() => {
          setVoiceParsed(null);
          setVoiceTranscript('');
          setVoiceNote('');
          setShowVoiceModal(true);
        }}
        className="fixed bottom-16 right-4 bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-4 py-3 rounded-full shadow-lg flex items-center gap-2 font-bold text-xs z-40 hover:scale-105 transition"
      >
        <Mic className="w-4 h-4" /> Bolkar Hisaab
      </button>

      {/* MODALS */}
      {showVoiceModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-md rounded-2xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base text-slate-800 flex items-center gap-1.5">
                <Mic className="w-4 h-4 text-purple-600" /> Bolkar Hisaab (AI Voice)
              </h3>
              <button onClick={() => setShowVoiceModal(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center py-2">
              <button
                onClick={startVoiceRecording}
                className={`w-16 h-16 rounded-full mx-auto flex items-center justify-center text-white shadow-lg transition ${
                  isListening ? 'bg-red-600 animate-pulse' : 'bg-purple-600 hover:bg-purple-700'
                }`}
              >
                <Mic className="w-7 h-7" />
              </button>
              <p className="text-xs font-semibold text-slate-600 mt-2">
                {isListening ? 'Listening... Speak now!' : 'Tap mic to speak (Auto saves in English)'}
              </p>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. Rahul ke 250 udhaar likh do"
                value={voiceTranscript}
                onChange={(e) => setVoiceTranscript(e.target.value)}
                className="flex-1 border rounded-xl px-3 py-2 text-xs"
              />
              <button
                onClick={() => parseVoiceWithGemini(voiceTranscript)}
                disabled={voiceLoading || !voiceTranscript.trim()}
                className="bg-indigo-600 text-white font-bold px-3 py-2 rounded-xl text-xs disabled:opacity-50"
              >
                {voiceLoading ? 'AI...' : 'Check'}
              </button>
            </div>

            {voiceParsed && (
              <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-amber-900 flex items-center gap-1">
                    <Edit3 className="w-3.5 h-3.5" /> Confirm Entry (English):
                  </span>
                  <select
                    value={voiceParsed.type}
                    onChange={(e) => setVoiceParsed({ ...voiceParsed, type: e.target.value as any })}
                    className="text-xs font-bold bg-white border rounded-lg px-2 py-1"
                  >
                    <option value="udhaar">Udhaar</option>
                    <option value="sale">Cash Sale</option>
                    <option value="expense">Expense</option>
                  </select>
                </div>

                {voiceNote && <p className="text-[10px] text-amber-800">{voiceNote}</p>}

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-500 font-bold">Name / Item (English):</label>
                    <input
                      type="text"
                      value={voiceParsed.name}
                      onChange={(e) => setVoiceParsed({ ...voiceParsed, name: e.target.value })}
                      className="w-full bg-white border rounded-lg px-2 py-1.5 font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-bold">Amount ₹:</label>
                    <input
                      type="number"
                      min={1}
                      value={voiceParsed.amount}
                      onChange={(e) => setVoiceParsed({ ...voiceParsed, amount: Math.max(0, Number(e.target.value)) })}
                      className="w-full bg-white border rounded-lg px-2 py-1.5 font-extrabold text-indigo-700"
                    />
                  </div>
                </div>

                {voiceParsed.type === 'sale' && (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-[10px] text-slate-500 font-bold">Size / Variant:</label>
                      <input
                        type="text"
                        value={voiceParsed.variantLabel}
                        onChange={(e) => setVoiceParsed({ ...voiceParsed, variantLabel: e.target.value })}
                        className="w-full bg-white border rounded-lg px-2 py-1"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 font-bold">Quantity:</label>
                      <input
                        type="number"
                        min={1}
                        value={voiceParsed.qty}
                        onChange={(e) => setVoiceParsed({ ...voiceParsed, qty: Math.max(1, Number(e.target.value)) })}
                        className="w-full bg-white border rounded-lg px-2 py-1"
                      />
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => setVoiceParsed(null)}
                    className="flex-1 bg-white border border-slate-300 text-slate-700 font-bold py-2 rounded-xl text-xs"
                  >
                    ✕ Cancel
                  </button>
                  <button
                    onClick={confirmAndSaveVoiceEntry}
                    className="flex-1 bg-emerald-600 text-white font-bold py-2 rounded-xl text-xs shadow"
                  >
                    ✓ Confirm & Save
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showOcrModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-2">
          <div className="bg-white w-full max-w-md rounded-2xl p-4 max-h-[92vh] overflow-y-auto space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base text-slate-800 flex items-center gap-1.5">
                <ScanLine className="w-4 h-4 text-indigo-600" /> AI Wholesale Invoice Scan
              </h3>
              <button onClick={() => setShowOcrModal(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="border-2 border-dashed border-indigo-300 bg-indigo-50/50 rounded-xl p-4 flex flex-col items-center justify-center text-indigo-700 cursor-pointer">
              <Camera className="w-7 h-7 mb-1" />
              <span className="text-xs font-bold">
                {ocrLoading ? 'Scanning Invoice (5 sec)...' : 'Capture or Upload Wholesale Bill Photo'}
              </span>
              <input type="file" accept="image/*" capture="environment" onChange={handleOcrBillUpload} className="hidden" />
            </label>

            {ocrItems.length > 0 && (
              <div className="space-y-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Wholesaler / Dealer Name:</label>
                  <input
                    type="text"
                    value={ocrDealerName}
                    onChange={(e) => setOcrDealerName(e.target.value)}
                    className="w-full border rounded-xl px-3 py-1.5 text-xs font-bold mt-0.5"
                  />
                </div>

                <div className="space-y-2">
                  {ocrItems.map((item, idx) => {
                    const priceDiff =
                      item.oldPurchasePrice !== null ? item.newPurchasePrice - item.oldPurchasePrice : null;
                    return (
                      <div key={idx} className="border rounded-xl p-2.5 bg-slate-50 space-y-2 text-xs">
                        <div className="flex justify-between items-center gap-1">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => {
                              const copy = [...ocrItems];
                              copy[idx].name = e.target.value;
                              setOcrItems(copy);
                            }}
                            className="font-bold bg-white border rounded px-2 py-1 flex-1"
                          />
                          <input
                            type="text"
                            value={item.variantLabel}
                            onChange={(e) => {
                              const copy = [...ocrItems];
                              copy[idx].variantLabel = e.target.value;
                              setOcrItems(copy);
                            }}
                            className="bg-white border rounded px-1.5 py-1 w-20 text-center"
                          />
                        </div>

                        {priceDiff !== null && priceDiff !== 0 && (
                          <div
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                              priceDiff > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {priceDiff > 0 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                            <span>
                              Rate Change: Old ₹{item.oldPurchasePrice} → New ₹{item.newPurchasePrice}
                            </span>
                          </div>
                        )}
                        {item.oldPurchasePrice === null && (
                          <span className="inline-block bg-purple-100 text-purple-800 px-2 py-0.5 rounded text-[10px] font-bold">
                            New Item (Not in stock yet)
                          </span>
                        )}

                        <div className="grid grid-cols-3 gap-1.5">
                          <div>
                            <span className="text-[9px] text-slate-500 block">Qty</span>
                            <input
                              type="number"
                              min={1}
                              value={item.qty}
                              onChange={(e) => {
                                const copy = [...ocrItems];
                                copy[idx].qty = Math.max(1, Number(e.target.value));
                                setOcrItems(copy);
                              }}
                              className="w-full bg-white border rounded px-1.5 py-1 font-bold"
                            />
                          </div>
                          <div>
                            <span className="text-[9px] text-slate-500 block">Cost ₹</span>
                            <input
                              type="number"
                              min={0}
                              value={item.newPurchasePrice}
                              onChange={(e) => {
                                const copy = [...ocrItems];
                                copy[idx].newPurchasePrice = Math.max(0, Number(e.target.value));
                                setOcrItems(copy);
                              }}
                              className="w-full bg-white border rounded px-1.5 py-1 font-bold"
                            />
                          </div>
                          <div>
                            <span className="text-[9px] text-slate-500 block">Sell ₹</span>
                            <input
                              type="number"
                              min={0}
                              value={item.sellingPrice}
                              onChange={(e) => {
                                const copy = [...ocrItems];
                                copy[idx].sellingPrice = Math.max(0, Number(e.target.value));
                                setOcrItems(copy);
                              }}
                              className="w-full bg-white border rounded px-1.5 py-1 font-bold text-indigo-700"
                            />
                          </div>
                        </div>

                        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 pt-1">
                          <input
                            type="checkbox"
                            checked={item.addToStock}
                            onChange={(e) => {
                              const copy = [...ocrItems];
                              copy[idx].addToStock = e.target.checked;
                              setOcrItems(copy);
                            }}
                          />
                          Add / update this item in Stock
                        </label>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={handleSaveOcrBillAndStock}
                  className="w-full bg-emerald-600 text-white font-bold py-3 rounded-xl shadow text-xs"
                >
                  ✓ Confirm: Save Wholesaler Bill & Stock
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {selectedProductForVariant && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-md rounded-2xl p-4">
            <div className="flex justify-between items-center mb-3">
              <div>
                <h3 className="font-bold text-base text-slate-800">{selectedProductForVariant.name}</h3>
                <p className="text-xs text-slate-500">Select Size / Variant:</p>
              </div>
              <button
                onClick={() => {
                  setRevealedCostKeys({});
                  setSelectedProductForVariant(null);
                }}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {selectedProductForVariant.variants.map((v) => {
                const peekKey = `modal-${selectedProductForVariant.id}-${v.id}`;
                const isCostVisible = !!revealedCostKeys[peekKey];
                return (
                  <div
                    key={v.id}
                    className={`p-3 rounded-xl border text-left transition ${
                      v.stock > 0
                        ? 'bg-indigo-50/50 border-indigo-200'
                        : 'bg-slate-100 border-slate-200 opacity-60'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <button
                        type="button"
                        disabled={v.stock <= 0}
                        onClick={() => {
                          setRevealedCostKeys({});
                          addToCart(selectedProductForVariant, v);
                        }}
                        className="flex-1 text-left"
                      >
                        <p className="font-bold text-sm text-slate-800">{v.label}</p>
                        <div className="flex justify-between items-center mt-1">
                          <span className="font-bold text-indigo-700 text-xs">₹{v.sellingPrice}</span>
                          <span className={`text-[11px] font-semibold ${v.stock > 0 ? 'text-slate-600' : 'text-red-600'}`}>
                            {v.stock > 0 ? `${v.stock} in stock` : 'Out of Stock'}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCostPeek(peekKey)}
                        className="ml-1.5 p-1 rounded-md bg-white border border-slate-200 text-slate-500 hover:text-indigo-600"
                        title="Peek Cost Price once (Owner PIN)"
                      >
                        {isCostVisible ? <EyeOff className="w-3.5 h-3.5 text-indigo-600" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {isCostVisible && (
                      <p className="mt-1.5 text-[10px] font-bold text-indigo-900 bg-white px-2 py-0.5 rounded border border-indigo-200">
                        Cost: ₹{v.purchasePrice} (Min Safe)
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showDirectAmountModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4">
            <h3 className="font-bold text-base text-slate-800 mb-3">Quick Direct Amount Item</h3>
            <form onSubmit={handleAddDirectAmount} className="space-y-3">
              <input
                type="text"
                placeholder="Item Name (Optional, e.g. Socks)"
                value={directItemName}
                onChange={(e) => setDirectItemName(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                min={1}
                autoFocus
                placeholder="Amount ₹ (e.g. 250) *"
                value={directAmount}
                onChange={(e) => setDirectAmount(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-base font-bold"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowDirectAmountModal(false)} className="flex-1 py-2.5 rounded-xl border font-semibold text-sm">
                  Cancel
                </button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm">
                  Add to Bill
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCheckoutModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-md rounded-2xl p-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-base text-slate-800">Payment & Bill Checkout</h3>
              <button onClick={() => setShowCheckoutModal(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-indigo-50 p-3 rounded-xl flex justify-between items-center mb-3">
              <span className="text-sm font-semibold text-indigo-900">Total Bill Amount:</span>
              <span className="text-xl font-extrabold text-indigo-700">₹{cartTotal}</span>
            </div>

            <form onSubmit={handleFinalizeBill} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700">Select Payment Mode:</label>
                <div className="grid grid-cols-3 gap-2 mt-1">
                  {(['Cash', 'UPI', 'Udhaar'] as const).map((mode) => (
                    <button
                      type="button"
                      key={mode}
                      onClick={() => setPaymentMode(mode)}
                      className={`py-2 rounded-xl font-bold text-xs border ${
                        paymentMode === mode
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {mode === 'Cash' && 'Cash'}
                      {mode === 'UPI' && 'UPI QR'}
                      {mode === 'Udhaar' && 'Udhaar'}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMode === 'UPI' && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  {shop.upiId ? (
                    <>
                      <p className="text-xs font-bold text-slate-700 mb-2">Scan QR to pay ₹{cartTotal}:</p>
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                          `upi://pay?pa=${shop.upiId}&pn=${shop.shopName}&am=${cartTotal}&cu=INR`
                        )}`}
                        alt="UPI QR"
                        className="w-40 h-40 mx-auto rounded-lg border bg-white p-1"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">{shop.upiId}</p>
                    </>
                  ) : (
                    <p className="text-xs text-red-600 font-semibold">UPI ID not configured!</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required={paymentMode === 'Udhaar'}
                  placeholder={paymentMode === 'Udhaar' ? 'Customer Name *' : 'Customer Name (Opt)'}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="border rounded-xl px-3 py-2 text-xs"
                />
                <input
                  type="tel"
                  maxLength={10}
                  placeholder="10-Digit Mobile (Opt)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="border rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow">
                ✓ Save & Print Bill
              </button>
            </form>
          </div>
        </div>
      )}

      {completedBill && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-5 text-center space-y-3">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-lg text-slate-800">Bill Generated!</h3>
            <div className="bg-slate-50 p-3 rounded-xl text-left text-[11px] font-mono text-slate-700 whitespace-pre-line border">
              {getReceiptText(completedBill)}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => shareOnWhatsApp(completedBill)}
                className="bg-green-600 text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow"
              >
                <Send className="w-3.5 h-3.5" /> WhatsApp Bill
              </button>
              <button
                onClick={() => shareOnSMS(completedBill)}
                className="bg-blue-600 text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow"
              >
                <MessageSquare className="w-3.5 h-3.5" /> SMS Bill
              </button>
            </div>
            <button onClick={() => setCompletedBill(null)} className="w-full py-2 text-xs font-bold text-slate-500">
              Done / New Bill
            </button>
          </div>
        </div>
      )}

      {showPastBillsModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-md rounded-2xl p-4 max-h-[85vh] overflow-y-auto space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base text-slate-800">Past Bills & Item Return</h3>
              <button onClick={() => setShowPastBillsModal(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by Bill No, Customer, Phone or Mode..."
                value={pastBillSearch}
                onChange={(e) => setPastBillSearch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none"
              />
            </div>

            {filteredPastBills.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No matching bills found.</p>
            ) : (
              <div className="space-y-2.5">
                {filteredPastBills.map((b) => (
                  <div key={b.id} className="border rounded-xl p-3 text-xs space-y-1.5 bg-slate-50">
                    <div className="flex justify-between font-bold text-slate-800">
                      <span>{b.id} • {b.customerName}</span>
                      <span>₹{b.totalAmount} ({b.paymentMode})</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {b.date} • {b.items.length} item(s)
                    </p>
                    <div className="flex justify-between items-center pt-2 border-t">
                      <div className="flex gap-2">
                        <button onClick={() => shareOnWhatsApp(b)} className="text-green-700 font-bold">WhatsApp</button>
                        <button onClick={() => shareOnSMS(b)} className="text-blue-700 font-bold">SMS</button>
                      </div>
                      {b.returned ? (
                        <span className="text-red-600 font-bold">Fully Returned</span>
                      ) : (
                        <button
                          onClick={() => openPartialReturnModal(b)}
                          className="bg-amber-100 text-amber-800 px-2.5 py-1 rounded-lg font-bold flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> Return Items
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PARTIAL ITEM RETURN MODAL */}
      {returnTargetBill && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-bold text-base text-slate-800">Select Items to Return</h3>
                <p className="text-[11px] text-slate-500">{returnTargetBill.id} • {returnTargetBill.customerName}</p>
              </div>
              <button onClick={() => setReturnTargetBill(null)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {returnTargetBill.items.map((item, idx) => {
                const returnableQty = item.qty - (item.returnedQty || 0);
                if (returnableQty <= 0) return null;
                const selectedQty = returnSelections[idx] || 0;
                return (
                  <div key={idx} className="border rounded-xl p-2.5 bg-slate-50 flex justify-between items-center text-xs">
                    <label className="flex items-center gap-2 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={selectedQty > 0}
                        onChange={(e) =>
                          setReturnSelections((prev) => ({
                            ...prev,
                            [idx]: e.target.checked ? 1 : 0,
                          }))
                        }
                      />
                      <div>
                        <p className="font-bold text-slate-800">{item.productName}</p>
                        <p className="text-[10px] text-slate-500">
                          {item.variantLabel} • ₹{item.sellingPrice} (Bought: {returnableQty})
                        </p>
                      </div>
                    </label>
                    {selectedQty > 0 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setReturnSelections((prev) => ({ ...prev, [idx]: Math.max(0, selectedQty - 1) }))
                          }
                          className="w-6 h-6 bg-white border rounded font-bold"
                        >
                          -
                        </button>
                        <span className="font-bold w-4 text-center">{selectedQty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setReturnSelections((prev) => ({
                              ...prev,
                              [idx]: Math.min(returnableQty, selectedQty + 1),
                            }))
                          }
                          className="w-6 h-6 bg-white border rounded font-bold"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReturnTargetBill(null)}
                className="flex-1 py-2.5 rounded-xl border text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPartialReturn}
                className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-bold shadow"
              >
                Confirm Return
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddUdhaarModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4">
            <h3 className="font-bold text-base text-slate-800 mb-3">Add Customer Udhaar</h3>
            <form onSubmit={handleManualUdhaarSubmit} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Customer Name *"
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="tel"
                maxLength={10}
                placeholder="10-Digit Mobile Number (Opt)"
                value={uPhone}
                onChange={(e) => setUPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="w-full border rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                min={1}
                placeholder="Udhaar Amount ₹ *"
                value={uAmount}
                onChange={(e) => setUAmount(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-base font-bold"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowAddUdhaarModal(false)} className="flex-1 py-2.5 rounded-xl border text-sm font-semibold">
                  Cancel
                </button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white text-sm font-bold">
                  Save Udhaar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WHOLESALER PAYMENT JAMA MODAL */}
      {payWholesalerTarget && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4 space-y-3">
            <h3 className="font-bold text-base text-slate-800">Pay Dealer: {payWholesalerTarget.dealerName}</h3>
            <p className="text-xs text-slate-500">
              Pending Balance: ₹{Math.max(0, payWholesalerTarget.billAmount - payWholesalerTarget.paidAmount)}
            </p>
            <form onSubmit={handleConfirmWholesalerPayment} className="space-y-3">
              <input
                type="number"
                required
                min={1}
                max={Math.max(1, payWholesalerTarget.billAmount - payWholesalerTarget.paidAmount)}
                autoFocus
                placeholder="Amount Paid ₹ *"
                value={wPayInput}
                onChange={(e) => setWPayInput(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-base font-bold"
              />
              <div className="grid grid-cols-2 gap-2">
                {(['Cash', 'UPI'] as const).map((m) => (
                  <button
                    type="button"
                    key={m}
                    onClick={() => setWPayMode(m)}
                    className={`py-2 rounded-xl text-xs font-bold border ${
                      wPayMode === m ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPayWholesalerTarget(null)}
                  className="flex-1 py-2.5 rounded-xl border text-xs font-bold"
                >
                  Cancel
                </button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                  ✓ Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WHOLESALER PAYMENT & BILL HISTORY LIST MODAL */}
      {viewHistoryWholesaler && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4 space-y-3">
            <div className="flex justify-between items-center border-b pb-2">
              <div>
                <h3 className="font-bold text-base text-slate-800">{viewHistoryWholesaler.dealerName}</h3>
                <p className="text-[11px] text-slate-500">Bills & Payment Ledger</p>
              </div>
              <button onClick={() => setViewHistoryWholesaler(null)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-2.5 rounded-xl flex justify-between text-xs font-bold">
              <span>Total Bill: ₹{viewHistoryWholesaler.billAmount}</span>
              <span className="text-emerald-700">Paid: ₹{viewHistoryWholesaler.paidAmount}</span>
              <span className="text-red-600">
                Due: ₹{Math.max(0, viewHistoryWholesaler.billAmount - viewHistoryWholesaler.paidAmount)}
              </span>
            </div>

            {(() => {
              const logs =
                viewHistoryWholesaler.paymentHistory && viewHistoryWholesaler.paymentHistory.length > 0
                  ? viewHistoryWholesaler.paymentHistory
                  : parseWholesalerNoteHistory(viewHistoryWholesaler.note);

              if (logs.length === 0) {
                return (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No entries recorded for this dealer yet.
                  </p>
                );
              }
              return (
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {logs.map((log, idx) => {
                    const isBill = log.entryType === 'New Bill';
                    return (
                      <div
                        key={log.id || idx}
                        className={`flex justify-between items-center border px-3 py-2 rounded-xl text-xs ${
                          isBill
                            ? 'bg-amber-50/70 border-amber-200'
                            : 'bg-emerald-50/70 border-emerald-200'
                        }`}
                      >
                        <div>
                          <p className="font-bold text-slate-800">
                            #{idx + 1} • {isBill ? `Bill Added +₹${log.amount}` : `Paid ₹${log.amount}`}
                          </p>
                          <p className="text-[10px] text-slate-500">Date: {log.date}</p>
                        </div>
                        <span
                          className={`bg-white border font-bold px-2 py-0.5 rounded-lg text-[10px] ${
                            isBill
                              ? 'border-amber-200 text-amber-800'
                              : 'border-emerald-200 text-emerald-800'
                          }`}
                        >
                          {isBill ? 'Bill' : log.mode}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            <button
              onClick={() => setViewHistoryWholesaler(null)}
              className="w-full py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
            >
              Close History
            </button>
          </div>
        </div>
      )}

      {showAddWholesalerModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4">
            <h3 className="font-bold text-base text-slate-800 mb-3">Wholesaler / Dealer Bill</h3>
            <form onSubmit={handleAddWholesalerSubmit} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Wholesaler / Agency Name *"
                value={wDealerName}
                onChange={(e) => setWDealerName(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={wDate}
                  onChange={(e) => setWDate(e.target.value)}
                  className="border rounded-xl px-2.5 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Note (Opt)"
                  value={wNote}
                  onChange={(e) => setWNote(e.target.value)}
                  className="border rounded-xl px-2.5 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="Total Bill ₹ *"
                  value={wBillAmt}
                  onChange={(e) => setWBillAmt(e.target.value)}
                  className="border rounded-xl px-3 py-2 text-sm font-bold"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Paid Now ₹"
                  value={wPaidAmt}
                  onChange={(e) => setWPaidAmt(e.target.value)}
                  className="border rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <label className="border-2 border-dashed border-slate-300 rounded-xl p-3 flex items-center justify-center gap-2 text-xs text-slate-600 cursor-pointer">
                <Camera className="w-4 h-4 text-indigo-600" />
                <span>{wPhoto ? '✓ Bill Photo Selected' : 'Capture Bill Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) compressImage(file, 500, setWPhoto);
                  }}
                  className="hidden"
                />
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowAddWholesalerModal(false)} className="flex-1 py-2.5 rounded-xl border text-sm font-semibold">
                  Cancel
                </button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                  Save Bill
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewBillPhoto && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={() => setViewBillPhoto(null)}>
          <div className="bg-white p-2 rounded-2xl max-w-sm w-full">
            <img src={viewBillPhoto} alt="Dealer Bill" className="w-full rounded-xl" />
            <button className="w-full py-2 mt-2 font-bold text-xs text-slate-700">Close Photo</button>
          </div>
        </div>
      )}

      {showExpenseModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4">
            <h3 className="font-bold text-base text-slate-800 mb-3">Record Shop Expense</h3>
            <form onSubmit={handleAddExpenseSubmit} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Expense Title (e.g. Tea, Transport, Electricity)"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                min={1}
                placeholder="Amount ₹ *"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-base font-bold"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowExpenseModal(false)} className="flex-1 py-2.5 rounded-xl border text-sm font-semibold">
                  Cancel
                </button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold">
                  Save Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-2">
          <div className="bg-white w-full max-w-md rounded-2xl p-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-3">
              <h2 className="font-bold text-base text-slate-800">
                {editingProduct ? `Update Stock: ${editingProduct.name}` : 'Add New Stock (Size / Rate Matrix)'}
              </h2>
              <button
                onClick={() => {
                  setEditingProduct(null);
                  setShowAddModal(false);
                }}
                className="text-slate-400 text-sm font-bold px-2"
              >
                ✕ Close
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-3">
              <div className="flex gap-2 items-center">
                <label className="w-16 h-16 rounded-xl border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 cursor-pointer overflow-hidden shrink-0">
                  {itemPhoto ? (
                    <img src={itemPhoto} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <Camera className="w-5 h-5" />
                      <span className="text-[9px] mt-0.5">Photo</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) compressImage(file, 200, setItemPhoto);
                    }}
                    className="hidden"
                  />
                </label>

                <div className="flex-1 space-y-2">
                  <input
                    type="text"
                    required
                    placeholder="Item Name (e.g. Puma Shoe / Cotton Shirt)"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      placeholder="Category"
                      value={itemCategory}
                      onChange={(e) => setItemCategory(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-1.5 text-xs"
                    />
                    <select
                      value={deadStockDaysInput}
                      onChange={(e) => setDeadStockDaysInput(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-xl px-2 py-1.5 text-xs bg-white font-semibold text-slate-700"
                      title="Dead Stock Alert Days"
                    >
                      <option value={15}>Dead Stock: 15d</option>
                      <option value={30}>Dead Stock: 30d</option>
                      <option value={60}>Dead Stock: 60d</option>
                      <option value={90}>Dead Stock: 90d</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-bold text-slate-700">Size / Rate Slabs & Stock:</label>
                  <button type="button" onClick={addCustomVariantRow} className="text-xs text-indigo-600 font-bold">
                    + Add Row
                  </button>
                </div>

                <div className="space-y-2 bg-slate-50 p-2 rounded-xl border">
                  {variants.map((v, idx) => (
                    <div key={v.id} className="grid grid-cols-12 gap-1.5 items-center bg-white p-1.5 rounded-lg border">
                      <input
                        type="text"
                        placeholder="Size/Rate"
                        value={v.label}
                        onChange={(e) => {
                          const updated = [...variants];
                          updated[idx].label = e.target.value;
                          setVariants(updated);
                        }}
                        className="col-span-3 border rounded px-1.5 py-1 text-xs font-semibold"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Cost ₹"
                        value={v.purchasePrice || ''}
                        onChange={(e) => {
                          const updated = [...variants];
                          updated[idx].purchasePrice = Math.max(0, Number(e.target.value));
                          setVariants(updated);
                        }}
                        className="col-span-3 border rounded px-1.5 py-1 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Sell ₹"
                        value={v.sellingPrice || ''}
                        onChange={(e) => {
                          const updated = [...variants];
                          updated[idx].sellingPrice = Math.max(0, Number(e.target.value));
                          setVariants(updated);
                        }}
                        className="col-span-3 border rounded px-1.5 py-1 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Qty"
                        value={v.stock || ''}
                        onChange={(e) => {
                          const updated = [...variants];
                          updated[idx].stock = Math.max(0, Number(e.target.value));
                          setVariants(updated);
                        }}
                        className="col-span-3 border rounded px-1.5 py-1 text-xs font-bold text-indigo-700"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-indigo-600 text-white font-bold py-3 rounded-xl shadow flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" /> {editingProduct ? 'Update Stock' : 'Save Stock'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 4-TAB BOTTOM NAVIGATION */}
      <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white border-t border-slate-200 grid grid-cols-4 py-1.5 z-40">
        <button
          onClick={() => {
            setRevealedCostKeys({});
            setActiveTab('billing');
          }}
          className={`flex flex-col items-center py-1 text-[11px] font-bold ${
            activeTab === 'billing' ? 'text-indigo-600' : 'text-slate-400'
          }`}
        >
          <ShoppingCart className="w-5 h-5 mb-0.5" />
          Billing
        </button>
        <button
          onClick={() => {
            setRevealedCostKeys({});
            setActiveTab('stock');
          }}
          className={`flex flex-col items-center py-1 text-[11px] font-bold ${
            activeTab === 'stock' ? 'text-indigo-600' : 'text-slate-400'
          }`}
        >
          <Package className="w-5 h-5 mb-0.5" />
          Stock
        </button>
        <button
          onClick={() => {
            setRevealedCostKeys({});
            setActiveTab('khata');
          }}
          className={`flex flex-col items-center py-1 text-[11px] font-bold ${
            activeTab === 'khata' ? 'text-indigo-600' : 'text-slate-400'
          }`}
        >
          <BookOpen className="w-5 h-5 mb-0.5" />
          Khata
        </button>
        <button
          onClick={() => {
            setRevealedCostKeys({});
            setActiveTab('galla');
          }}
          className={`flex flex-col items-center py-1 text-[11px] font-bold ${
            activeTab === 'galla' ? 'text-indigo-600' : 'text-slate-400'
          }`}
        >
          <Wallet className="w-5 h-5 mb-0.5" />
          Galla
        </button>
      </div>
    </div>
  );
}
