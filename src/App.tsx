import React, { useState, useEffect } from 'react';
import {
  Store, Package, Plus, AlertTriangle, Camera, Search,
  Trash2, CheckCircle2, Sparkles, Cloud, CloudOff,
  ShoppingCart, MessageSquare, Send, RotateCcw, Receipt, X,
  BookOpen, Wallet, Lock, Unlock, Image as ImageIcon, TrendingUp,
  Mic, ScanLine, Key, Edit3, ArrowUp, ArrowDown, LogOut
} from 'lucide-react';

// --- SUPABASE CLOUD CONFIG ---
const SUPABASE_URL = 'https://mmkoddyasbocqdutqnrp.supabase.co';
const SUPABASE_KEY = 'sb_publishable_eUyEOoIagIQjnEglDslaRg_aWf85WWo';

async function sbFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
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

// --- TYPES ---
interface Variant {
  id: string;
  label: string;
  purchasePrice: number;
  sellingPrice: number;
  stock: number;
  lowStockLimit: number;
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
  ownerEmail: string; // Used for Mobile Number or Email login
  shopName: string;
  upiId: string;
  shopType: 'Footwear' | 'Clothing' | 'Kirana' | 'General';
  ownerPin: string;
}

interface CartItem {
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  purchasePrice: number;
  sellingPrice: number;
  qty: number;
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

interface WholesalerEntry {
  id: string;
  dealerName: string;
  date: string;
  billAmount: number;
  paidAmount: number;
  note: string;
  billPhoto?: string;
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

// Calls secure Vercel /api/ai proxy first, falls back to local key if running locally
async function callSecureAI(customKey: string, parts: any[]) {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parts, customKey }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.result) return data.result;
    }
  } catch {
    // Fallback to direct client call if /api/ai route is unavailable (e.g. StackBlitz)
  }

  if (!customKey) throw new Error('Server AI unavailable & no local key');

  const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${customKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );
    const data = await res.json();
    if (res.ok && data?.candidates?.[0]?.content?.parts?.[0]?.text) {
      const clean = data.candidates[0].content.parts[0].text.replace(/```json|```/g, '').trim();
      return JSON.parse(clean);
    }
  }
  throw new Error('AI response failed');
}

function offlineFallbackParse(text: string): VoiceParsedAction {
  const lower = text.toLowerCase();
  const numMatch = text.match(/(\d+(\.\d+)?)/);
  const amount = numMatch ? Number(numMatch[1]) : 0;

  let type: 'udhaar' | 'sale' | 'expense' = 'udhaar';
  if (lower.includes('bik') || lower.includes('bech') || lower.includes('sale') || lower.includes('cash')) {
    type = 'sale';
  } else if (lower.includes('kharch') || lower.includes('chai') || lower.includes('bhada') || lower.includes('bijli')) {
    type = 'expense';
  }

  const cleanedName = text
    .replace(/\d+/g, '')
    .replace(/(के|का|की|को|रुपये|रुपए|उधार|लिख|दो|ऐड|कर|बिक|गया|खर्चा|तारीख|ke|ka|ki|ko|rupaye|udhaar|likh|do|add|kar)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    type,
    name: cleanedName || (type === 'expense' ? 'Dukaan Kharcha' : 'Customer'),
    variantLabel: '',
    qty: 1,
    amount,
    rawText: text,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'billing' | 'stock' | 'khata' | 'galla'>('billing');
  const [khataSubTab, setKhataSubTab] = useState<'customer' | 'wholesaler'>('customer');
  const [isStaffMode, setIsStaffMode] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<'synced' | 'syncing' | 'offline'>('synced');

  const [geminiKey, setGeminiKey] = useState<string>(() => localStorage.getItem('vyapar_gemini_key') || '');
  const [showKeyModal, setShowKeyModal] = useState(false);

  const [shop, setShop] = useState<ShopProfile | null>(() => {
    const saved = localStorage.getItem('vyapar_shop');
    return saved ? JSON.parse(saved) : null;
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

  const [wholesalers, setWholesalers] = useState<WholesalerEntry[]>(() => {
    const saved = localStorage.getItem('vyapar_wholesalers');
    return saved ? JSON.parse(saved) : [];
  });

  const [expenses, setExpenses] = useState<ExpenseItem[]>(() => {
    const saved = localStorage.getItem('vyapar_expenses');
    return saved ? JSON.parse(saved) : [];
  });

  // Login / Setup Form States
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [loginIdInput, setLoginIdInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [shopName, setShopName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [shopType, setShopType] = useState<'Footwear' | 'Clothing' | 'Kirana' | 'General'>('Footwear');
  const [ownerPin, setOwnerPin] = useState('1234');

  const [showAddModal, setShowAddModal] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'dead'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('');
  const [itemPhoto, setItemPhoto] = useState<string>('');
  const [variants, setVariants] = useState<Variant[]>([]);

  const [billSearch, setBillSearch] = useState('');
  const [selectedProductForVariant, setSelectedProductForVariant] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showDirectAmountModal, setShowDirectAmountModal] = useState(false);
  const [directItemName, setDirectItemName] = useState('');
  const [directAmount, setDirectAmount] = useState('');

  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'UPI' | 'Udhaar'>('Cash');
  const [completedBill, setCompletedBill] = useState<Bill | null>(null);
  const [showPastBillsModal, setShowPastBillsModal] = useState(false);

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

  // Local Cache Sync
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
    localStorage.setItem('vyapar_wholesalers', JSON.stringify(wholesalers));
  }, [wholesalers]);
  useEffect(() => {
    localStorage.setItem('vyapar_expenses', JSON.stringify(expenses));
  }, [expenses]);

  // Pull Cloud Data on App Load
  useEffect(() => {
    if (shop?.id) {
      pullCloudData(shop.id);
    }
  }, [shop?.id]);

  const pullCloudData = async (shopId: string) => {
    setCloudStatus('syncing');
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
          }))
        );
      }
      if (dbExpenses) {
        setExpenses(
          dbExpenses.map((e: any) => ({
            id: e.id,
            date: e.date_str,
            isoDate: e.iso_date,
            title: e.title,
            amount: Number(e.amount),
          }))
        );
      }
      setCloudStatus('synced');
    } catch {
      setCloudStatus('offline');
    }
  };

  // Cloud Sync Helpers
  const syncProductToCloud = async (prod: Product, shopId?: string) => {
    const sid = shopId || shop?.id;
    if (!sid) return;
    setCloudStatus('syncing');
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
      setCloudStatus('synced');
    } catch {
      setCloudStatus('offline');
    }
  };

  const syncBillToCloud = async (bill: Bill, shopId?: string) => {
    const sid = shopId || shop?.id;
    if (!sid) return;
    setCloudStatus('syncing');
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
      setCloudStatus('synced');
    } catch {
      setCloudStatus('offline');
    }
  };

  const syncUdhaarToCloud = async (u: CustomerUdhaar, shopId?: string) => {
    const sid = shopId || shop?.id;
    if (!sid) return;
    setCloudStatus('syncing');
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
      setCloudStatus('synced');
    } catch {
      setCloudStatus('offline');
    }
  };

  const syncWholesalerToCloud = async (w: WholesalerEntry, shopId?: string) => {
    const sid = shopId || shop?.id;
    if (!sid) return;
    setCloudStatus('syncing');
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
      setCloudStatus('synced');
    } catch {
      setCloudStatus('offline');
    }
  };

  const syncExpenseToCloud = async (exp: ExpenseItem, shopId?: string) => {
    const sid = shopId || shop?.id;
    if (!sid) return;
    setCloudStatus('syncing');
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
      setCloudStatus('synced');
    } catch {
      setCloudStatus('offline');
    }
  };

  // --- SHOP REGISTER & LOGIN (CLOUD SYNCED) ---
  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim() || !loginIdInput.trim()) return;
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
          owner_pin: ownerPin || '1234',
        }),
      });
      const dbShop = created?.[0];
      const profile: ShopProfile = {
        id: dbShop?.id,
        ownerEmail: cleanId,
        shopName: shopName.trim(),
        upiId: upiId.trim(),
        shopType,
        ownerPin: ownerPin || '1234',
      };
      setShop(profile);
      if (dbShop?.id) await pullCloudData(dbShop.id);
    } catch (err: any) {
      alert(`Cloud Connect Note: Offline mode mein shuru ho raha hai (${err?.message})`);
      setShop({
        ownerEmail: loginIdInput.trim(),
        shopName: shopName.trim(),
        upiId: upiId.trim(),
        shopType,
        ownerPin: ownerPin || '1234',
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleExistingShopLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginIdInput.trim()) return;
    setAuthLoading(true);
    try {
      const cleanId = encodeURIComponent(loginIdInput.trim().toLowerCase());
      const rows = await sbFetch(`shops?owner_email=eq.${cleanId}`);
      if (!rows || rows.length === 0) {
        alert('Is Mobile / Email se koi dukaan register nahi mili! Kripya "Nayi Dukaan Banayein" chunein.');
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
        ownerPin: dbShop.owner_pin || '1234',
      };
      setShop(profile);
      await pullCloudData(dbShop.id);
    } catch (err: any) {
      alert(`Login Error: ${err?.message || 'Internet check karein'}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    if (confirm('Kya aap is dukaan se Logout karna chahte hain? (Data cloud par safe rahega)')) {
      localStorage.removeItem('vyapar_shop');
      localStorage.removeItem('vyapar_products');
      localStorage.removeItem('vyapar_bills');
      localStorage.removeItem('vyapar_udhaar');
      localStorage.removeItem('vyapar_wholesalers');
      localStorage.removeItem('vyapar_expenses');
      setShop(null);
      setProducts([]);
      setBills([]);
      setUdhaarList([]);
      setWholesalers([]);
      setExpenses([]);
    }
  };

  const saveGeminiKey = (key: string) => {
    const cleanKey = key.trim();
    setGeminiKey(cleanKey);
    localStorage.setItem('vyapar_gemini_key', cleanKey);
    setShowKeyModal(false);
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
      setActiveTab('billing');
      alert('Staff / Chhotu Mode ON! Ab profit aur khata lock ho gaya hai.');
    } else {
      const enteredPin = prompt('Owner PIN daalein (Default: 1234):');
      if (enteredPin === (shop?.ownerPin || '1234')) {
        setIsStaffMode(false);
      } else if (enteredPin !== null) {
        alert('Galat PIN!');
      }
    }
  };

  const openAddProduct = () => {
    const defaults = DEFAULT_VARIANTS_BY_TYPE[shop?.shopType || 'General'];
    const today = new Date().toISOString().split('T')[0];
    setVariants(
      defaults.map((label, idx) => ({
        id: `${Date.now()}-${idx}`,
        label,
        purchasePrice: 0,
        sellingPrice: 0,
        stock: 0,
        lowStockLimit: 2,
        lastSoldDate: today,
      }))
    );
    setItemName('');
    setItemCategory(shop?.shopType || 'General');
    setItemPhoto('');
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
        lastSoldDate: today,
      },
    ]);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const validVariants = variants.filter((v) => v.label.trim() !== '' && (v.stock > 0 || v.sellingPrice > 0));
    if (!itemName.trim() || validVariants.length === 0) {
      alert('Kripya item ka naam aur kam se kam ek Size/Rate aur Stock bharein!');
      return;
    }
    const newProduct: Product = {
      id: Date.now().toString(),
      name: itemName.trim(),
      category: itemCategory.trim() || 'General',
      photo: itemPhoto,
      variants: validVariants,
    };
    setProducts([newProduct, ...products]);
    syncProductToCloud(newProduct);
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
          { id: 'v1', label: 'Size 7', purchasePrice: 900, sellingPrice: 1350, stock: 4, lowStockLimit: 2, lastSoldDate: todayStr },
          { id: 'v2', label: 'Size 8', purchasePrice: 900, sellingPrice: 1350, stock: 1, lowStockLimit: 2, lastSoldDate: todayStr },
          { id: 'v3', label: 'Size 9', purchasePrice: 900, sellingPrice: 1350, stock: 5, lowStockLimit: 2, lastSoldDate: todayStr },
        ],
      },
      {
        id: `${Date.now()}-2`,
        name: 'Cotton Formal Shirt',
        category: 'Men Wear',
        variants: [
          { id: 'v4', label: 'M (₹450 Slab)', purchasePrice: 300, sellingPrice: 450, stock: 8, lowStockLimit: 3, lastSoldDate: todayStr },
          { id: 'v5', label: 'L (₹650 Slab)', purchasePrice: 420, sellingPrice: 650, stock: 2, lowStockLimit: 3, lastSoldDate: todayStr },
          { id: 'v6', label: 'XL (₹850 Slab)', purchasePrice: 550, sellingPrice: 850, stock: 6, lowStockLimit: 2, lastSoldDate: oldDateStr },
        ],
      },
    ];
    setProducts(demoItems);
    demoItems.forEach((p) => syncProductToCloud(p));
  };

  const deleteProduct = async (id: string) => {
    if (!confirm('Kya aap is item ko delete karna chahte hain?')) return;
    setProducts(products.filter((p) => p.id !== id));
    if (shop?.id) {
      try {
        await sbFetch(`products?id=eq.${id}`, { method: 'DELETE' });
      } catch {}
    }
  };

  const addToCart = (product: Product, variant: Variant) => {
    if (variant.stock <= 0) {
      alert(`${product.name} (${variant.label}) ka stock khatam hai!`);
      return;
    }
    const existingIndex = cart.findIndex((c) => c.productId === product.id && c.variantId === variant.id);
    if (existingIndex > -1) {
      const updated = [...cart];
      if (updated[existingIndex].qty + 1 > variant.stock) {
        alert(`Sirf ${variant.stock} pcs available hain!`);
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
    if (!amt || amt <= 0) return;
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
    const newQty = updated[index].qty + delta;
    if (newQty <= 0) updated.splice(index, 1);
    else updated[index].qty = newQty;
    setCart(updated);
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.sellingPrice * item.qty, 0);

  const addOrUpdateCustomerUdhaar = (name: string, phone: string, amountDelta: number) => {
    const todayStr = new Date().toLocaleDateString('en-IN');
    const existingIdx = udhaarList.findIndex(
      (u) => u.name.toLowerCase() === name.trim().toLowerCase()
    );
    if (existingIdx > -1) {
      const updated = [...udhaarList];
      updated[existingIdx].balance = Math.max(0, updated[existingIdx].balance + amountDelta);
      if (phone) updated[existingIdx].phone = phone;
      updated[existingIdx].lastUpdated = todayStr;
      setUdhaarList(updated);
      syncUdhaarToCloud(updated[existingIdx]);
    } else if (amountDelta > 0) {
      const newEntry: CustomerUdhaar = {
        id: Date.now().toString(),
        name: name.trim(),
        phone: phone.trim(),
        balance: amountDelta,
        lastUpdated: todayStr,
      };
      setUdhaarList([newEntry, ...udhaarList]);
      syncUdhaarToCloud(newEntry);
    }
  };

  const handleFinalizeBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (paymentMode === 'Udhaar' && !customerName.trim()) {
      alert('Udhaar bill ke liye Customer ka naam likhna zaroori hai!');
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

  const handleReturnBill = (billId: string) => {
    const targetBill = bills.find((b) => b.id === billId);
    if (!targetBill || targetBill.returned) return;
    if (!confirm(`Kya aap ${targetBill.id} (₹${targetBill.totalAmount}) ke items wapas stock mein lena chahte hain?`)) return;

    const restoredProducts = products.map((prod) => {
      const hasMatch = targetBill.items.some((i) => i.productId === prod.id);
      if (!hasMatch) return prod;
      const updatedProd = {
        ...prod,
        variants: prod.variants.map((v) => {
          const match = targetBill.items.find((i) => i.productId === prod.id && i.variantId === v.id);
          if (match) return { ...v, stock: v.stock + match.qty };
          return v;
        }),
      };
      syncProductToCloud(updatedProd);
      return updatedProd;
    });
    setProducts(restoredProducts);

    if (targetBill.paymentMode === 'Udhaar') {
      addOrUpdateCustomerUdhaar(targetBill.customerName, targetBill.customerPhone, -targetBill.totalAmount);
    }

    const updatedBill = { ...targetBill, returned: true };
    setBills(bills.map((b) => (b.id === billId ? updatedBill : b)));
    syncBillToCloud(updatedBill);
    alert('Items wapas stock mein add ho gaye hain!');
  };

  // --- AI FEATURE 1: BOLKAR HISAAB (USES SECURE /api/ai SERVER PROXY) ---
  const startVoiceRecording = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Is browser mein direct mic support nahi hai, neeche box mein type karke "Check" dabayein!');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'hi-IN';
    recognition.interimResults = false;
    setIsListening(true);
    recognition.onresult = (event: any) => {
      const spoken = event.results[0][0].transcript;
      setVoiceTranscript(spoken);
      setIsListening(false);
      parseVoiceWithGemini(spoken);
    };
    recognition.onerror = () => {
      setIsListening(false);
      alert('Awaaz saaf nahi sunayi di, kripya dobara bolein ya type karein.');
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

    const prompt = `Parse this Indian shopkeeper Hindi/Hinglish voice note into JSON:
Text: "${spokenText}"
Inventory: [${inventoryContext}]
Return JSON: {"type": "udhaar" | "sale" | "expense", "name": "customer or item or expense name", "variantLabel": "size if mentioned else empty", "qty": 1, "amount": number}`;

    try {
      const parsed = await callSecureAI(geminiKey, [{ text: prompt }]);
      setVoiceParsed({
        type: parsed.type || 'udhaar',
        name: parsed.name || '',
        variantLabel: parsed.variantLabel || '',
        qty: Number(parsed.qty) || 1,
        amount: Number(parsed.amount) || 0,
        rawText: spokenText,
      });
    } catch {
      const fallback = offlineFallbackParse(spokenText);
      setVoiceParsed(fallback);
      setVoiceNote('Smart Offline mode se fill kiya gaya hai, kripya check karein.');
    } finally {
      setVoiceLoading(false);
    }
  };

  const confirmAndSaveVoiceEntry = () => {
    if (!voiceParsed) return;
    const todayIso = new Date().toISOString().split('T')[0];

    if (voiceParsed.type === 'udhaar') {
      addOrUpdateCustomerUdhaar(voiceParsed.name || 'Customer', '', voiceParsed.amount);
      alert(`✓ ${voiceParsed.name} ke ₹${voiceParsed.amount} Udhaar Khata mein save ho gaye!`);
    } else if (voiceParsed.type === 'expense') {
      const newExp: ExpenseItem = {
        id: Date.now().toString(),
        date: new Date().toLocaleDateString('en-IN'),
        isoDate: todayIso,
        title: voiceParsed.name || 'Kharcha',
        amount: voiceParsed.amount,
      };
      setExpenses([newExp, ...expenses]);
      syncExpenseToCloud(newExp);
      alert(`✓ ₹${voiceParsed.amount} Kharcha save ho gaya!`);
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
            productName: voiceParsed.name,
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
      alert(`✓ ₹${voiceParsed.amount} ki Bikri (Cash) aur Stock update ho gaya!`);
    }

    setVoiceParsed(null);
    setVoiceTranscript('');
    setShowVoiceModal(false);
  };

  // --- AI FEATURE 2: PARCHA / BILL SCAN (USES SECURE /api/ai SERVER PROXY) ---
  const handleOcrBillUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    compressImage(file, 700, async (base64DataUrl) => {
      setOcrPhotoBase64(base64DataUrl);
      setOcrLoading(true);
      setOcrItems([]);

      const base64Pure = base64DataUrl.split(',')[1];
      const prompt = `Extract all items from this Indian wholesale shop bill into JSON:
{"dealerName": "Dealer name", "items": [{"name": "Item name", "variantLabel": "Size or Standard", "qty": 1, "purchasePrice": 100}]}`;

      try {
        const parsed = await callSecureAI(geminiKey, [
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
            qty: Number(item.qty) || 1,
            newPurchasePrice: Number(item.purchasePrice) || 0,
            sellingPrice: existingSellPrice,
            oldPurchasePrice: oldPrice,
            addToStock: true,
          };
        });

        setOcrItems(mappedItems);
      } catch (err: any) {
        alert(`Parcha Scan Error: ${err?.message || 'Kripya Internet check karein'}`);
      } finally {
        setOcrLoading(false);
      }
    });
  };

  const handleSaveOcrBillAndStock = () => {
    const totalBillAmt = ocrItems.reduce((s, i) => s + i.newPurchasePrice * i.qty, 0);
    const todayIso = new Date().toISOString().split('T')[0];

    const newWholesalerEntry: WholesalerEntry = {
      id: Date.now().toString(),
      dealerName: ocrDealerName.trim() || 'Wholesaler',
      date: todayIso,
      billAmount: totalBillAmt,
      paidAmount: 0,
      note: `AI Scanned Bill (${ocrItems.length} items)`,
      billPhoto: ocrPhotoBase64 || undefined,
    };
    setWholesalers([newWholesalerEntry, ...wholesalers]);
    syncWholesalerToCloud(newWholesalerEntry);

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
    alert('✓ Wholesaler Bill aur Stock dono Cloud par save ho gaye!');
  };

  // --- SHARE HELPERS ---
  const getReceiptText = (bill: Bill) => {
    const itemsList = bill.items
      .map((i) => `• ${i.productName} (${i.variantLabel}) x${i.qty} = ₹${i.sellingPrice * i.qty}`)
      .join('\n');
    return `*${shop?.shopName}*\nBill No: ${bill.id} (${bill.date})\nCustomer: ${bill.customerName}\n------------------\n${itemsList}\n------------------\n*Total: ₹${bill.totalAmount}* (${bill.paymentMode})\nDhanyavaad!`;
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
    const msg = `Namaste ${u.name}, ${shop?.shopName} par aapka ₹${u.balance} udhaar baaki hai. Kripya jaldi jama karein.${upiPart}`;
    if (channel === 'wa') {
      const phone = u.phone ? `91${u.phone.replace(/\D/g, '').slice(-10)}` : '';
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
    } else {
      window.open(`sms:${u.phone || ''}?body=${encodeURIComponent(msg)}`, '_self');
    }
  };

  const handleManualUdhaarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uName.trim() || !Number(uAmount)) return;
    addOrUpdateCustomerUdhaar(uName, uPhone, Number(uAmount));
    setUName('');
    setUPhone('');
    setUAmount('');
    setShowAddUdhaarModal(false);
  };

  const handleSettleUdhaar = (u: CustomerUdhaar) => {
    const paidStr = prompt(`${u.name} (Baaki: ₹${u.balance}) ne kitne rupaye jama kiye?`, String(u.balance));
    const paid = Number(paidStr);
    if (!paid || paid <= 0) return;
    addOrUpdateCustomerUdhaar(u.name, u.phone, -paid);
  };

  const handleAddWholesalerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wDealerName.trim() || !Number(wBillAmt)) return;
    const entry: WholesalerEntry = {
      id: Date.now().toString(),
      dealerName: wDealerName.trim(),
      date: wDate,
      billAmount: Number(wBillAmt),
      paidAmount: Number(wPaidAmt) || 0,
      note: wNote.trim(),
      billPhoto: wPhoto || undefined,
    };
    setWholesalers([entry, ...wholesalers]);
    syncWholesalerToCloud(entry);
    setWDealerName('');
    setWBillAmt('');
    setWPaidAmt('');
    setWNote('');
    setWPhoto('');
    setShowAddWholesalerModal(false);
  };

  const handleAddExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || !Number(expAmount)) return;
    const todayIso = new Date().toISOString().split('T')[0];
    const newExp: ExpenseItem = {
      id: Date.now().toString(),
      date: new Date().toLocaleDateString('en-IN'),
      isoDate: todayIso,
      title: expTitle.trim(),
      amount: Number(expAmount),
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
      if (diffDays >= 60 && v.stock > 0) {
        deadStockItems.push({ productName: p.name, variantLabel: v.label, stock: v.stock, days: diffDays });
      }
    });
  });

  const todayIso = new Date().toISOString().split('T')[0];
  const todaysBills = bills.filter((b) => b.isoDate === todayIso && !b.returned);
  const todayCash = todaysBills.filter((b) => b.paymentMode === 'Cash').reduce((s, b) => s + b.totalAmount, 0);
  const todayUPI = todaysBills.filter((b) => b.paymentMode === 'UPI').reduce((s, b) => s + b.totalAmount, 0);
  const todayUdhaar = todaysBills.filter((b) => b.paymentMode === 'Udhaar').reduce((s, b) => s + b.totalAmount, 0);
  const todayTotalSales = todayCash + todayUPI + todayUdhaar;
  const todayGrossProfit = todaysBills.reduce((s, b) => s + b.totalProfit, 0);
  const todaysExpenses = expenses.filter((e) => e.isoDate === todayIso);
  const todayExpenseTotal = todaysExpenses.reduce((s, e) => s + e.amount, 0);
  const todayNetProfit = todayGrossProfit - todayExpenseTotal;

  // --- CLOUD LOGIN / SHOP SETUP SCREEN ---
  if (!shop) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
        <div className="bg-white w-full max-w-md rounded-2xl shadow-lg p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 p-3 rounded-xl text-white">
              <Store className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-800">Local Vyapar OS</h1>
              <p className="text-xs text-slate-500">Cloud Backup + Multi-Phone Sync Ready ☁️</p>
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
              Nayi Dukaan Banayein
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={`py-2 rounded-lg text-xs font-bold ${
                authMode === 'login' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              Purani Dukaan Login
            </button>
          </div>

          {authMode === 'login' ? (
            <form onSubmit={handleExistingShopLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Apna Mobile Number ya Email daalein *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Jaise: 9876543210"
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
                {authLoading ? 'Cloud se data la rahe hain...' : 'Dukaan Kholein (Cloud Sync) →'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSaveShop} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dukandar Mobile Number / Email (Cloud Backup ID) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Jaise: 9876543210"
                  value={loginIdInput}
                  onChange={(e) => setLoginIdInput(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Dukaan Ka Naam *</label>
                <input
                  type="text"
                  required
                  placeholder="Jaise: MKR Collection"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Dukaan Kis Cheez Ki Hai? *</label>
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
                      {type === 'Footwear' && '👟 Shoes / Chappal'}
                      {type === 'Clothing' && '👕 Kapde (Garments)'}
                      {type === 'Kirana' && '🛒 Kirana / Ration'}
                      {type === 'General' && '🏪 General / Other'}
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
                  <label className="block text-xs font-bold text-slate-700 mb-1">Owner PIN</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={ownerPin}
                    onChange={(e) => setOwnerPin(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-md"
              >
                {authLoading ? 'Cloud Account Ban Raha Hai...' : 'Dukaan Shuru Karein →'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const filteredStockProducts = products.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (filterMode === 'low') return p.variants.some((v) => v.stock <= v.lowStockLimit);
    if (filterMode === 'dead') {
      return p.variants.some((v) => {
        const diffDays = Math.floor((Date.now() - new Date(v.lastSoldDate).getTime()) / (1000 * 60 * 60 * 24));
        return diffDays >= 60 && v.stock > 0;
      });
    }
    return true;
  });

  const billingProducts = products.filter((p) =>
    p.name.toLowerCase().includes(billSearch.toLowerCase()) ||
    p.category.toLowerCase().includes(billSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-100 pb-28 font-sans max-w-md mx-auto shadow-xl relative">
      {/* TOP HEADER */}
      <div className="bg-indigo-700 text-white p-4 rounded-b-2xl shadow">
        <div className="flex justify-between items-center">
          <div>
            <div className="font-bold text-lg text-white leading-tight flex items-center gap-1.5">
              <span>{shop.shopName}</span>
              {cloudStatus === 'synced' && <Cloud className="w-4 h-4 text-emerald-300" title="Cloud Synced" />}
              {cloudStatus === 'syncing' && <Cloud className="w-4 h-4 text-amber-300 animate-pulse" title="Syncing..." />}
              {cloudStatus === 'offline' && <CloudOff className="w-4 h-4 text-red-300" title="Offline Mode" />}
            </div>
            <p className="text-xs text-indigo-200">
              {shop.shopType} • {isStaffMode ? '🔒 Staff' : '👑 Owner'}
            </p>
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={() => setShowPastBillsModal(true)}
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
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Item search karein..."
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm focus:outline-none"
              />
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
                Trial ke liye Sample Data load karein:
              </p>
              <button
                onClick={loadDemoData}
                className="bg-amber-500 text-white font-bold py-2 px-4 rounded-xl text-xs inline-flex items-center gap-1"
              >
                <Sparkles className="w-4 h-4" /> Sample Items Load Karein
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
                  onClick={() => setSelectedProductForVariant(product)}
                  className="bg-white p-3 rounded-2xl shadow-sm border border-slate-100 text-left hover:border-indigo-400 transition flex flex-col justify-between"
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
                      <p className="text-[10px] text-slate-400">{product.variants.length} Sizes/Rates</p>
                    </div>
                  </div>
                  <div className="flex justify-between items-center pt-1.5 border-t border-slate-100">
                    <span className="text-xs font-bold text-indigo-700">₹{minPrice}+</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${totalStock > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                      {totalStock} left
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
                <button onClick={() => setCart([])} className="text-xs text-red-500 font-semibold">
                  Clear All
                </button>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {cart.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs bg-slate-50 p-2 rounded-xl">
                    <div>
                      <p className="font-bold text-slate-800">{item.productName}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.variantLabel} • ₹{item.sellingPrice}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => updateCartQty(idx, -1)} className="w-6 h-6 rounded-lg bg-white border font-bold">-</button>
                      <span className="font-bold w-4 text-center">{item.qty}</span>
                      <button onClick={() => updateCartQty(idx, 1)} className="w-6 h-6 rounded-lg bg-white border font-bold">+</button>
                      <span className="font-bold text-slate-800 w-12 text-right">₹{item.sellingPrice * item.qty}</span>
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={() => setShowCheckoutModal(true)}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow flex justify-between items-center px-4"
              >
                <span>Bill Banayein (Checkout)</span>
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
                <span>Low Stock Alert ({lowStockAlerts.length} Sizes Kam Hain)</span>
              </div>
              <div className="space-y-1 max-h-20 overflow-y-auto">
                {lowStockAlerts.map((a, i) => (
                  <p key={i} className="text-xs text-red-600">
                    • <b>{a.productName}</b> ka <b>{a.variantLabel}</b> sirf <b>{a.stock} bacha</b> hai!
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
              <Plus className="w-4 h-4" /> Naya Maal Add Karein
            </button>
          </div>

          <div className="px-3 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Stock mein search karein..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm focus:outline-none"
              />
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
                Low Size ({lowStockAlerts.length})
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
                      {!isStaffMode && (
                        <button onClick={() => deleteProduct(product.id)} className="text-slate-400 hover:text-red-500 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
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
                            isLow ? 'bg-red-600 text-white' : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {v.stock} pcs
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
              📒 Customer Udhaar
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
              🚚 Wholesaler Khata {isStaffMode && '🔒'}
            </button>
          </div>

          {khataSubTab === 'customer' && (
            <div className="space-y-3">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex justify-between items-center">
                <div>
                  <p className="text-[11px] text-amber-800 font-semibold">Total Market Mein Baaki:</p>
                  <p className="text-xl font-extrabold text-amber-900">
                    ₹{udhaarList.reduce((s, u) => s + u.balance, 0)}
                  </p>
                </div>
                <button
                  onClick={() => setShowAddUdhaarModal(true)}
                  className="bg-amber-600 text-white font-bold px-3 py-2 rounded-xl text-xs shadow flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" /> Udhaar Likhein
                </button>
              </div>

              {udhaarList.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8 bg-white rounded-2xl">
                  Kisi customer par udhaar baaki nahi hai.
                </p>
              ) : (
                udhaarList.map((u) => (
                  <div key={u.id} className="bg-white p-3.5 rounded-2xl shadow-sm border space-y-2.5">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-sm text-slate-800">{u.name}</h4>
                        <p className="text-[11px] text-slate-500">
                          {u.phone || 'No Phone'} • Last: {u.lastUpdated}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-base font-extrabold text-red-600">₹{u.balance}</span>
                        <p className="text-[10px] text-slate-400">Baaki</p>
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
                        ✓ Jama Karein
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
                    <p className="text-[11px] text-indigo-800 font-semibold">Dealers Ko Dena Baaki:</p>
                    <p className="text-xl font-extrabold text-indigo-900">
                      ₹{wholesalers.reduce((s, w) => s + (w.billAmount - w.paidAmount), 0)}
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
                  <ScanLine className="w-4 h-4" /> ✨ AI Parcha Scan (Photo Se Auto Stock + Rate Alert)
                </button>
              </div>

              {wholesalers.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8 bg-white rounded-2xl">
                  Abhi kisi wholesaler ka bill add nahi hai.
                </p>
              ) : (
                wholesalers.map((w) => {
                  const pending = w.billAmount - w.paidAmount;
                  return (
                    <div key={w.id} className="bg-white p-3.5 rounded-2xl shadow-sm border space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-bold text-sm text-slate-800">{w.dealerName}</h4>
                          <p className="text-[11px] text-slate-500">Date: {w.date}</p>
                          {w.note && <p className="text-[11px] text-slate-600 mt-0.5">{w.note}</p>}
                        </div>
                        <div className="text-right text-xs">
                          <p className="text-slate-500">Bill: ₹{w.billAmount}</p>
                          <p className="text-emerald-600 font-semibold">Paid: ₹{w.paidAmount}</p>
                          <p className="font-extrabold text-red-600">Baaki: ₹{pending}</p>
                        </div>
                      </div>

                      {w.billPhoto && (
                        <button
                          onClick={() => setViewBillPhoto(w.billPhoto!)}
                          className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-indigo-600" /> Kachha / Pakka Bill Photo Dekhein
                        </button>
                      )}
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
              <p className="text-xs text-slate-500">Sirf dukaan malik (Owner PIN) hi aaj ka munafa dekh sakte hain.</p>
            </div>
          ) : (
            <>
              <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-4 rounded-2xl shadow">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-emerald-100 font-semibold">Aaj Ka Asli Munafa (Net Profit)</span>
                  <TrendingUp className="w-5 h-5 text-emerald-200" />
                </div>
                <div className="text-3xl font-extrabold mt-1">
                  {todayNetProfit >= 0 ? `₹${todayNetProfit}` : `-₹${Math.abs(todayNetProfit)}`}
                </div>
                <p className="text-[11px] text-emerald-100 mt-1">
                  Gross Margin ₹{todayGrossProfit} − Aaj Ka Kharcha ₹{todayExpenseTotal}
                </p>
              </div>

              <div className="bg-white p-3.5 rounded-2xl shadow-sm border space-y-2.5">
                <div className="flex justify-between items-center border-b pb-2">
                  <span className="font-bold text-sm text-slate-800">Aaj Ki Total Bikri</span>
                  <span className="font-extrabold text-base text-indigo-700">₹{todayTotalSales}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-emerald-50 p-2 rounded-xl">
                    <p className="text-slate-500 text-[10px]">💵 Cash Galla</p>
                    <p className="font-bold text-emerald-800 mt-0.5">₹{todayCash}</p>
                  </div>
                  <div className="bg-indigo-50 p-2 rounded-xl">
                    <p className="text-slate-500 text-[10px]">📱 UPI Bank</p>
                    <p className="font-bold text-indigo-800 mt-0.5">₹{todayUPI}</p>
                  </div>
                  <div className="bg-amber-50 p-2 rounded-xl">
                    <p className="text-slate-500 text-[10px]">📒 Udhaar Gaya</p>
                    <p className="font-bold text-amber-800 mt-0.5">₹{todayUdhaar}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl shadow-sm border space-y-2.5">
                <div className="flex justify-between items-center">
                  <h4 className="font-bold text-sm text-slate-800">Dukaan Ke Kharche (Aaj)</h4>
                  <button
                    onClick={() => setShowExpenseModal(true)}
                    className="bg-red-50 text-red-600 font-bold px-2.5 py-1 rounded-lg text-xs flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Kharcha Likhein
                  </button>
                </div>

                {todaysExpenses.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">Aaj koi kharcha nahi likha gaya hai.</p>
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
                {isListening ? 'Sun raha hoon... Boliye!' : 'Mic dabakar bolein (Ya neeche type karein)'}
              </p>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Jaise: Rahul ke 250 udhaar likh do"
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
                    <Edit3 className="w-3.5 h-3.5" /> Confirmation: Kya yeh sahi hai?
                  </span>
                  <select
                    value={voiceParsed.type}
                    onChange={(e) => setVoiceParsed({ ...voiceParsed, type: e.target.value as any })}
                    className="text-xs font-bold bg-white border rounded-lg px-2 py-1"
                  >
                    <option value="udhaar">📒 Udhaar</option>
                    <option value="sale">💵 Cash Bikri</option>
                    <option value="expense">💸 Kharcha</option>
                  </select>
                </div>

                {voiceNote && <p className="text-[10px] text-amber-800">{voiceNote}</p>}

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-500 font-bold">Naam / Item:</label>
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
                      value={voiceParsed.amount}
                      onChange={(e) => setVoiceParsed({ ...voiceParsed, amount: Number(e.target.value) })}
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
                        value={voiceParsed.qty}
                        onChange={(e) => setVoiceParsed({ ...voiceParsed, qty: Number(e.target.value) })}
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
                <ScanLine className="w-4 h-4 text-indigo-600" /> AI Parcha / Bill Scan
              </h3>
              <button onClick={() => setShowOcrModal(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="border-2 border-dashed border-indigo-300 bg-indigo-50/50 rounded-xl p-4 flex flex-col items-center justify-center text-indigo-700 cursor-pointer">
              <Camera className="w-7 h-7 mb-1" />
              <span className="text-xs font-bold">
                {ocrLoading ? 'AI Bill Padh Raha Hai (5 sec)...' : 'Wholesale Bill Ki Photo Khinchein / Upload Karein'}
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
                              Rate Change: Purana ₹{item.oldPurchasePrice} → Naya ₹{item.newPurchasePrice}
                            </span>
                          </div>
                        )}
                        {item.oldPurchasePrice === null && (
                          <span className="inline-block bg-purple-100 text-purple-800 px-2 py-0.5 rounded text-[10px] font-bold">
                            ✨ Naya Item (Stock mein nahi tha)
                          </span>
                        )}

                        <div className="grid grid-cols-3 gap-1.5">
                          <div>
                            <span className="text-[9px] text-slate-500 block">Qty</span>
                            <input
                              type="number"
                              value={item.qty}
                              onChange={(e) => {
                                const copy = [...ocrItems];
                                copy[idx].qty = Number(e.target.value);
                                setOcrItems(copy);
                              }}
                              className="w-full bg-white border rounded px-1.5 py-1 font-bold"
                            />
                          </div>
                          <div>
                            <span className="text-[9px] text-slate-500 block">Kharid ₹</span>
                            <input
                              type="number"
                              value={item.newPurchasePrice}
                              onChange={(e) => {
                                const copy = [...ocrItems];
                                copy[idx].newPurchasePrice = Number(e.target.value);
                                setOcrItems(copy);
                              }}
                              className="w-full bg-white border rounded px-1.5 py-1 font-bold"
                            />
                          </div>
                          <div>
                            <span className="text-[9px] text-slate-500 block">Bechne Ka ₹</span>
                            <input
                              type="number"
                              value={item.sellingPrice}
                              onChange={(e) => {
                                const copy = [...ocrItems];
                                copy[idx].sellingPrice = Number(e.target.value);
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
                          Is item ko Stock mein add/update karein
                        </label>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={handleSaveOcrBillAndStock}
                  className="w-full bg-emerald-600 text-white font-bold py-3 rounded-xl shadow text-xs"
                >
                  ✓ Confirm: Wholesaler Bill & Stock Save Karein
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
                <p className="text-xs text-slate-500">Size ya Rate Slab chunein:</p>
              </div>
              <button onClick={() => setSelectedProductForVariant(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {selectedProductForVariant.variants.map((v) => (
                <button
                  key={v.id}
                  disabled={v.stock <= 0}
                  onClick={() => addToCart(selectedProductForVariant, v)}
                  className={`p-3 rounded-xl border text-left transition ${
                    v.stock > 0
                      ? 'bg-indigo-50/50 border-indigo-200 hover:bg-indigo-100'
                      : 'bg-slate-100 border-slate-200 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <p className="font-bold text-sm text-slate-800">{v.label}</p>
                  <div className="flex justify-between items-center mt-1">
                    <span className="font-bold text-indigo-700 text-xs">₹{v.sellingPrice}</span>
                    <span className="text-[11px] text-slate-600">{v.stock} in stock</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showDirectAmountModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4">
            <h3 className="font-bold text-base text-slate-800 mb-3">Direct Amount Item</h3>
            <form onSubmit={handleAddDirectAmount} className="space-y-3">
              <input
                type="text"
                placeholder="Item ka naam (Optional, e.g. Socks)"
                value={directItemName}
                onChange={(e) => setDirectItemName(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                autoFocus
                placeholder="Amount ₹ (e.g. 250)"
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
              <h3 className="font-bold text-base text-slate-800">Payment & Bill Finalize</h3>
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
                <label className="text-xs font-bold text-slate-700">Payment Mode Chunein:</label>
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
                      {mode === 'Cash' && '💵 Cash'}
                      {mode === 'UPI' && '📱 UPI QR'}
                      {mode === 'Udhaar' && '📒 Udhaar'}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMode === 'UPI' && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  {shop.upiId ? (
                    <>
                      <p className="text-xs font-bold text-slate-700 mb-2">Customer ko ₹{cartTotal} scan karne bolein:</p>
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
                    <p className="text-xs text-red-600 font-semibold">UPI ID set nahi hai!</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder={paymentMode === 'Udhaar' ? 'Customer Naam *' : 'Customer Naam (Opt)'}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="border rounded-xl px-3 py-2 text-xs"
                />
                <input
                  type="tel"
                  placeholder="Mobile No. (WhatsApp/SMS)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="border rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow">
                ✓ Bill Save Karein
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
            <h3 className="font-bold text-lg text-slate-800">Bill Ban Gaya!</h3>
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
                <MessageSquare className="w-3.5 h-3.5" /> SMS Text Bill
              </button>
            </div>
            <button onClick={() => setCompletedBill(null)} className="w-full py-2 text-xs font-bold text-slate-500">
              Done / Naya Bill
            </button>
          </div>
        </div>
      )}

      {showPastBillsModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-md rounded-2xl p-4 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-base text-slate-800">Purane Bills & Return/Exchange</h3>
              <button onClick={() => setShowPastBillsModal(false)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            {bills.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">Abhi koi bill nahi bana hai.</p>
            ) : (
              <div className="space-y-2.5">
                {bills.map((b) => (
                  <div key={b.id} className="border rounded-xl p-3 text-xs space-y-1.5 bg-slate-50">
                    <div className="flex justify-between font-bold text-slate-800">
                      <span>{b.id} • {b.customerName}</span>
                      <span>₹{b.totalAmount} ({b.paymentMode})</span>
                    </div>
                    <p className="text-[11px] text-slate-500">{b.date}</p>
                    <div className="flex justify-between items-center pt-2 border-t">
                      <div className="flex gap-2">
                        <button onClick={() => shareOnWhatsApp(b)} className="text-green-700 font-bold">WhatsApp</button>
                        <button onClick={() => shareOnSMS(b)} className="text-blue-700 font-bold">SMS</button>
                      </div>
                      {b.returned ? (
                        <span className="text-red-600 font-bold">Returned</span>
                      ) : (
                        <button
                          onClick={() => handleReturnBill(b.id)}
                          className="bg-amber-100 text-amber-800 px-2.5 py-1 rounded-lg font-bold flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> Return / Exchange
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

      {showAddUdhaarModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4">
            <h3 className="font-bold text-base text-slate-800 mb-3">Naya Udhaar Likhein</h3>
            <form onSubmit={handleManualUdhaarSubmit} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Customer Ka Naam *"
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="tel"
                placeholder="Mobile Number"
                value={uPhone}
                onChange={(e) => setUPhone(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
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

      {showAddWholesalerModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4">
            <h3 className="font-bold text-base text-slate-800 mb-3">Wholesaler / Dealer Bill</h3>
            <form onSubmit={handleAddWholesalerSubmit} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Wholesaler / Agency Ka Naam *"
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
                  placeholder="Note"
                  value={wNote}
                  onChange={(e) => setWNote(e.target.value)}
                  className="border rounded-xl px-2.5 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  placeholder="Total Bill ₹ *"
                  value={wBillAmt}
                  onChange={(e) => setWBillAmt(e.target.value)}
                  className="border rounded-xl px-3 py-2 text-sm font-bold"
                />
                <input
                  type="number"
                  placeholder="Abhi Diya ₹"
                  value={wPaidAmt}
                  onChange={(e) => setWPaidAmt(e.target.value)}
                  className="border rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <label className="border-2 border-dashed border-slate-300 rounded-xl p-3 flex items-center justify-center gap-2 text-xs text-slate-600 cursor-pointer">
                <Camera className="w-4 h-4 text-indigo-600" />
                <span>{wPhoto ? '✓ Bill Photo Selected' : 'Bill Ki Photo Khinchein'}</span>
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
            <h3 className="font-bold text-base text-slate-800 mb-3">Dukaan Ka Kharcha Likhein</h3>
            <form onSubmit={handleAddExpenseSubmit} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Kis cheez ka kharcha? (e.g. Chai, Bhaada)"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                className="w-full border rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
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
                  Save Kharcha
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
              <h2 className="font-bold text-base text-slate-800">Naya Maal (Size / Rate Matrix)</h2>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 text-sm font-bold px-2">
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
                    placeholder="Item Ka Naam (e.g. Puma Shoe / Cotton Shirt)"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Category (e.g. Shoes, Shirt, Dal)"
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-bold text-slate-700">Size / Rate Slabs aur Stock:</label>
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
                        placeholder="Kharid ₹"
                        value={v.purchasePrice || ''}
                        onChange={(e) => {
                          const updated = [...variants];
                          updated[idx].purchasePrice = Number(e.target.value);
                          setVariants(updated);
                        }}
                        className="col-span-3 border rounded px-1.5 py-1 text-xs"
                      />
                      <input
                        type="number"
                        placeholder="Bech ₹"
                        value={v.sellingPrice || ''}
                        onChange={(e) => {
                          const updated = [...variants];
                          updated[idx].sellingPrice = Number(e.target.value);
                          setVariants(updated);
                        }}
                        className="col-span-3 border rounded px-1.5 py-1 text-xs"
                      />
                      <input
                        type="number"
                        placeholder="Qty"
                        value={v.stock || ''}
                        onChange={(e) => {
                          const updated = [...variants];
                          updated[idx].stock = Number(e.target.value);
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
                <CheckCircle2 className="w-4 h-4" /> Stock Save Karein
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 4-TAB BOTTOM NAVIGATION */}
      <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white border-t border-slate-200 grid grid-cols-4 py-1.5 z-40">
        <button
          onClick={() => setActiveTab('billing')}
          className={`flex flex-col items-center py-1 text-[11px] font-bold ${
            activeTab === 'billing' ? 'text-indigo-600' : 'text-slate-400'
          }`}
        >
          <ShoppingCart className="w-5 h-5 mb-0.5" />
          Billing
        </button>
        <button
          onClick={() => setActiveTab('stock')}
          className={`flex flex-col items-center py-1 text-[11px] font-bold ${
            activeTab === 'stock' ? 'text-indigo-600' : 'text-slate-400'
          }`}
        >
          <Package className="w-5 h-5 mb-0.5" />
          Stock
        </button>
        <button
          onClick={() => setActiveTab('khata')}
          className={`flex flex-col items-center py-1 text-[11px] font-bold ${
            activeTab === 'khata' ? 'text-indigo-600' : 'text-slate-400'
          }`}
        >
          <BookOpen className="w-5 h-5 mb-0.5" />
          Khata
        </button>
        <button
          onClick={() => setActiveTab('galla')}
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
