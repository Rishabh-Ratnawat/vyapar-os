import React, { useState, useEffect, useRef } from 'react';
import {
  ShoppingBag, Package, BookOpen, Wallet, Mic, Plus, Search,
  AlertTriangle, CheckCircle2, ArrowUpRight, ArrowDownLeft,
  Camera, Lock, Unlock, Send, Trash2, Store, X, IndianRupee,
  RefreshCw, TrendingUp, Users, Truck, Sparkles, Edit3,
  MessageSquare, RotateCcw, Image as ImageIcon, Check,
  Cloud, CloudOff, LogOut, Smartphone, KeyRound, Eye, EyeOff,
  Sun, Moon, CalendarClock, Receipt
} from 'lucide-react';

// ==========================================
// SUPABASE CLOUD CONFIG
// ==========================================
const SUPABASE_URL = 'https://mmkoddyasbocqdutqnrp.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ta29kZHlhc2JvY3FkdXRxbnJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUxOTc1OTMsImV4cCI6MjA5MDc3MzU5M30.t_4Q_S28f_P3h2w222k1a5Q9a8_3b_5b_7c_9d_1e_3f_5a';

const sbHeaders = {
  'apikey': SUPABASE_ANON_KEY,
  'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
  'Prefer': 'return=representation'
};

async function sbFetch(path: string, options: RequestInit = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: { ...sbHeaders, ...(options.headers || {}) }
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// ==========================================
// TYPES & INTERFACES
// ==========================================
interface Variant {
  id: string;
  label: string;
  costPrice: number;
  sellPrice: number;
  stock: number;
  minAlert: number;
}

interface Product {
  id: string;
  name: string;
  category: string;
  photoUrl?: string;
  variants: Variant[];
  updatedAt: number;
  deadStockDays: number;
}

interface CartItem {
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  costPrice: number;
  sellPrice: number;
  qty: number;
  maxStock: number;
}

interface BillItem {
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  costPrice: number;
  sellPrice: number;
  qty: number;
  returnedQty?: number;
}

interface Bill {
  id: string;
  dateStr: string;
  isoDate: string;
  customerName: string;
  customerPhone: string;
  items: BillItem[];
  totalAmount: number;
  totalProfit: number;
  paymentMode: 'Cash' | 'UPI' | 'Udhaar';
  returned?: boolean;
}

interface UdhaarHistoryEntry {
  id: string;
  dateStr: string;
  isoDate: string;
  type: 'jama' | 'udhaar';
  amount: number;
  note?: string;
}

interface CustomerUdhaar {
  id: string;
  name: string;
  phone: string;
  balance: number;
  lastUpdated: string;
  history: UdhaarHistoryEntry[];
}

interface WholesalerPaymentEntry {
  id: string;
  dateStr: string;
  isoDate: string;
  amount: number;
  mode: 'Cash' | 'UPI' | 'Bank';
  note?: string;
}

interface WholesalerEntry {
  id: string;
  dealerName: string;
  dateStr: string;
  billAmount: number;
  paidAmount: number;
  note: string;
  billPhotoUrl?: string;
  payments: WholesalerPaymentEntry[];
}

interface Expense {
  id: string;
  dateStr: string;
  isoDate: string;
  title: string;
  amount: number;
}

interface ShopProfile {
  id: string;
  ownerEmail: string;
  shopName: string;
  upiId: string;
  shopType: string;
  ownerPin: string;
}

// ==========================================
// HELPERS
// ==========================================
const getTodayISO = () => new Date().toISOString().split('T')[0];
const getDisplayDate = () =>
  new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const uid = () => `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

function compressImage(file: File, maxDim = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ==========================================
// MAIN APP COMPONENT
// ==========================================
export default function App() {
  // Theme State (Dark / Light)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('vyapar_theme');
    return saved ? saved === 'dark' : false;
  });

  useEffect(() => {
    localStorage.setItem('vyapar_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Auth & Shop Profile
  const [shop, setShop] = useState<ShopProfile | null>(() => {
    try {
      const saved = localStorage.getItem('vyapar_shop_v2');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [loginId, setLoginId] = useState('');
  const [regShopName, setRegShopName] = useState('');
  const [regUpi, setRegUpi] = useState('');
  const [regShopType, setRegShopType] = useState('Footwear & Shoes');
  const [regPin, setRegPin] = useState('1234');
  const [authLoading, setAuthLoading] = useState(false);

  // Sync Status
  const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'offline'>('synced');

  // Navigation & Security
  const [activeTab, setActiveTab] = useState<'billing' | 'stock' | 'khata' | 'galla'>('billing');
  const [isStaffMode, setIsStaffMode] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinAction, setPinAction] = useState<'unlock_staff' | 'reveal_cost'>('unlock_staff');
  const [pinInput, setPinInput] = useState('');

  // Revealed Cost Price IDs in Cart (resets when cart clears or locked)
  const [revealedCartKeys, setRevealedCartKeys] = useState<Record<string, boolean>>({});
  const [pendingRevealKey, setPendingRevealKey] = useState<string | null>(null);

  // Core Business State
  const [products, setProducts] = useState<Product[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [udhaarList, setUdhaarList] = useState<CustomerUdhaar[]>([]);
  const [wholesalers, setWholesalers] = useState<WholesalerEntry[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  // Billing Tab State
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'UPI' | 'Udhaar'>('Cash');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickTitle, setQuickTitle] = useState('General Item');
  const [showQuickBill, setShowQuickBill] = useState(false);
  const [showUpiQr, setShowUpiQr] = useState(false);
  const [lastCompletedBill, setLastCompletedBill] = useState<Bill | null>(null);
  const [showRecentBills, setShowRecentBills] = useState(false);

  // Partial Return Modal State
  const [returnBillModal, setReturnBillModal] = useState<Bill | null>(null);
  const [returnQtys, setReturnQtys] = useState<Record<number, number>>({});

  // Stock Tab State
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'dead'>('all');
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('General');
  const [prodPhoto, setProdPhoto] = useState('');
  const [prodDeadDays, setProdDeadDays] = useState('60');
  const [prodVariants, setProdVariants] = useState<Variant[]>([
    { id: uid(), label: 'Standard', costPrice: 0, sellPrice: 0, stock: 1, minAlert: 2 }
  ]);

  // Khata Tab State
  const [khataSubTab, setKhataSubTab] = useState<'customer' | 'wholesaler'>('customer');
  const [udhaarSearch, setUdhaarSearch] = useState('');
  const [showNewUdhaarModal, setShowNewUdhaarModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAmount, setNewCustAmount] = useState('');

  // Customer Jama Modal
  const [jamaCustomer, setJamaCustomer] = useState<CustomerUdhaar | null>(null);
  const [jamaAmount, setJamaAmount] = useState('');
  const [jamaNote, setJamaNote] = useState('');

  // Wholesaler Modals
  const [showWholesalerModal, setShowWholesalerModal] = useState(false);
  const [wsDealer, setWsDealer] = useState('');
  const [wsBillAmt, setWsBillAmt] = useState('');
  const [wsPaidAmt, setWsPaidAmt] = useState('');
  const [wsNote, setWsNote] = useState('');
  const [wsPhoto, setWsPhoto] = useState('');

  const [payWholesaler, setPayWholesaler] = useState<WholesalerEntry | null>(null);
  const [wsPayAmt, setWsPayAmt] = useState('');
  const [wsPayMode, setWsPayMode] = useState<'Cash' | 'UPI' | 'Bank'>('Cash');
  const [wsPayNote, setWsPayNote] = useState('');

  // Galla / Expense State
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');

  // AI Voice ("Bolkar Hisaab") State
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceText, setVoiceText] = useState('');
  const [voiceProcessing, setVoiceProcessing] = useState(false);
  const [voicePreview, setVoicePreview] = useState<any>(null);
  const recognitionRef = useRef<any>(null);

  // AI Parcha Scan State
  const [showScanModal, setShowScanModal] = useState(false);
  const [scanLoading, setScanLoading] = useState(false);
  const [scannedBillData, setScannedBillData] = useState<any>(null);
  const [scanPhotoPreview, setScanPhotoPreview] = useState('');

  // ==========================================
  // LOAD DATA FROM LOCAL + SUPABASE CLOUD
  // ==========================================
  useEffect(() => {
    if (!shop) return;
    const prefix = `vyapar_${shop.id}_`;
    try {
      const p = localStorage.getItem(prefix + 'products');
      const b = localStorage.getItem(prefix + 'bills');
      const u = localStorage.getItem(prefix + 'udhaar');
      const w = localStorage.getItem(prefix + 'wholesalers');
      const e = localStorage.getItem(prefix + 'expenses');
      if (p) setProducts(JSON.parse(p));
      if (b) setBills(JSON.parse(b));
      if (u) setUdhaarList(JSON.parse(u));
      if (w) setWholesalers(JSON.parse(w));
      if (e) setExpenses(JSON.parse(e));
    } catch {}

    syncFromCloud(shop.id);
  }, [shop?.id]);

  const syncFromCloud = async (shopId: string) => {
    setSyncStatus('syncing');
    try {
      const [cloudProds, cloudBills, cloudUdhaar, cloudWs, cloudExp] = await Promise.all([
        sbFetch(`products?shop_id=eq.${shopId}&select=*`),
        sbFetch(`bills?shop_id=eq.${shopId}&order=created_at.desc&select=*`),
        sbFetch(`customer_udhaar?shop_id=eq.${shopId}&select=*`),
        sbFetch(`wholesalers?shop_id=eq.${shopId}&select=*`),
        sbFetch(`expenses?shop_id=eq.${shopId}&select=*`)
      ]);

      const prefix = `vyapar_${shopId}_`;

      if (Array.isArray(cloudProds)) {
        const mapped: Product[] = cloudProds.map((r: any) => ({
          id: r.id,
          name: r.name,
          category: r.category || 'General',
          photoUrl: r.photo_url || '',
          variants: Array.isArray(r.variants) ? r.variants : [],
          updatedAt: r.updated_at ? new Date(r.updated_at).getTime() : Date.now(),
          deadStockDays: Number(r.dead_stock_days) || 60
        }));
        setProducts(mapped);
        localStorage.setItem(prefix + 'products', JSON.stringify(mapped));
      }

      if (Array.isArray(cloudBills)) {
        const mapped: Bill[] = cloudBills.map((r: any) => ({
          id: r.id,
          dateStr: r.date_str,
          isoDate: r.iso_date,
          customerName: r.customer_name || 'Walk-in Customer',
          customerPhone: r.customer_phone || '',
          items: Array.isArray(r.items) ? r.items : [],
          totalAmount: Number(r.total_amount) || 0,
          totalProfit: Number(r.total_profit) || 0,
          paymentMode: r.payment_mode || 'Cash',
          returned: Boolean(r.returned)
        }));
        setBills(mapped);
        localStorage.setItem(prefix + 'bills', JSON.stringify(mapped));
      }

      if (Array.isArray(cloudUdhaar)) {
        const mapped: CustomerUdhaar[] = cloudUdhaar.map((r: any) => ({
          id: r.id,
          name: r.name,
          phone: r.phone || '',
          balance: Number(r.balance) || 0,
          lastUpdated: r.last_updated || '',
          history: Array.isArray(r.history) ? r.history : []
        }));
        setUdhaarList(mapped);
        localStorage.setItem(prefix + 'udhaar', JSON.stringify(mapped));
      }

      if (Array.isArray(cloudWs)) {
        const mapped: WholesalerEntry[] = cloudWs.map((r: any) => ({
          id: r.id,
          dealerName: r.dealer_name,
          dateStr: r.date_str || '',
          billAmount: Number(r.bill_amount) || 0,
          paidAmount: Number(r.paid_amount) || 0,
          note: r.note || '',
          billPhotoUrl: r.bill_photo_url || '',
          payments: Array.isArray(r.payments) ? r.payments : []
        }));
        setWholesalers(mapped);
        localStorage.setItem(prefix + 'wholesalers', JSON.stringify(mapped));
      }

      if (Array.isArray(cloudExp)) {
        const mapped: Expense[] = cloudExp.map((r: any) => ({
          id: r.id,
          dateStr: r.date_str || '',
          isoDate: r.iso_date || getTodayISO(),
          title: r.title,
          amount: Number(r.amount) || 0
        }));
        setExpenses(mapped);
        localStorage.setItem(prefix + 'expenses', JSON.stringify(mapped));
      }

      setSyncStatus('synced');
    } catch (err) {
      console.error('Cloud sync failed:', err);
      setSyncStatus('offline');
    }
  };

  // ==========================================
  // CLOUD UPSERT HELPERS
  // ==========================================
  const saveProducts = async (updated: Product[]) => {
    if (!shop) return;
    setProducts(updated);
    localStorage.setItem(`vyapar_${shop.id}_products`, JSON.stringify(updated));
    setSyncStatus('syncing');
    try {
      const payload = updated.map((p) => ({
        id: p.id,
        shop_id: shop.id,
        name: p.name,
        category: p.category,
        photo_url: p.photoUrl || '',
        variants: p.variants,
        dead_stock_days: p.deadStockDays || 60,
        updated_at: new Date(p.updatedAt).toISOString()
      }));
      await sbFetch('products?on_conflict=id', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(payload)
      });
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    }
  };

  const upsertBill = async (bill: Bill, allBills: Bill[]) => {
    if (!shop) return;
    setBills(allBills);
    localStorage.setItem(`vyapar_${shop.id}_bills`, JSON.stringify(allBills));
    setSyncStatus('syncing');
    try {
      await sbFetch('bills?on_conflict=id', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          id: bill.id,
          shop_id: shop.id,
          date_str: bill.dateStr,
          iso_date: bill.isoDate,
          customer_name: bill.customerName,
          customer_phone: bill.customerPhone,
          items: bill.items,
          total_amount: bill.totalAmount,
          total_profit: bill.totalProfit,
          payment_mode: bill.paymentMode,
          returned: Boolean(bill.returned)
        })
      });
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    }
  };

  const saveUdhaarList = async (updated: CustomerUdhaar[]) => {
    if (!shop) return;
    setUdhaarList(updated);
    localStorage.setItem(`vyapar_${shop.id}_udhaar`, JSON.stringify(updated));
    setSyncStatus('syncing');
    try {
      const payload = updated.map((u) => ({
        id: u.id,
        shop_id: shop.id,
        name: u.name,
        phone: u.phone,
        balance: u.balance,
        last_updated: u.lastUpdated,
        history: u.history || []
      }));
      await sbFetch('customer_udhaar?on_conflict=id', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(payload)
      });
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    }
  };

  const saveWholesalers = async (updated: WholesalerEntry[]) => {
    if (!shop) return;
    setWholesalers(updated);
    localStorage.setItem(`vyapar_${shop.id}_wholesalers`, JSON.stringify(updated));
    setSyncStatus('syncing');
    try {
      const payload = updated.map((w) => ({
        id: w.id,
        shop_id: shop.id,
        dealer_name: w.dealerName,
        date_str: w.dateStr,
        bill_amount: w.billAmount,
        paid_amount: w.paidAmount,
        note: w.note,
        bill_photo_url: w.billPhotoUrl || '',
        payments: w.payments || []
      }));
      await sbFetch('wholesalers?on_conflict=id', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(payload)
      });
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    }
  };

  const saveExpenses = async (updated: Expense[]) => {
    if (!shop) return;
    setExpenses(updated);
    localStorage.setItem(`vyapar_${shop.id}_expenses`, JSON.stringify(updated));
    setSyncStatus('syncing');
    try {
      const payload = updated.map((e) => ({
        id: e.id,
        shop_id: shop.id,
        date_str: e.dateStr,
        iso_date: e.isoDate,
        title: e.title,
        amount: e.amount
      }));
      await sbFetch('expenses?on_conflict=id', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(payload)
      });
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    }
  };

  // ==========================================
  // AUTHENTICATION (LOGIN / REGISTER)
  // ==========================================
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = loginId.trim().toLowerCase();
    if (!cleanId) return alert('Kripya apna Mobile Number ya Email ID darj karein.');
    setAuthLoading(true);

    try {
      const existing = await sbFetch(`shops?owner_email=eq.${encodeURIComponent(cleanId)}&select=*`);
      if (authMode === 'login') {
        if (!existing || existing.length === 0) {
          alert('Is Mobile Number / Email se koi dukaan registered nahi hai. Pehle "New Shop Register" karein.');
          setAuthLoading(false);
          return;
        }
        const row = existing[0];
        const profile: ShopProfile = {
          id: row.id,
          ownerEmail: row.owner_email,
          shopName: row.shop_name,
          upiId: row.upi_id || '',
          shopType: row.shop_type || 'General Store',
          ownerPin: row.owner_pin || '1234'
        };
        setShop(profile);
        localStorage.setItem('vyapar_shop_v2', JSON.stringify(profile));
      } else {
        if (existing && existing.length > 0) {
          const row = existing[0];
          const profile: ShopProfile = {
            id: row.id,
            ownerEmail: row.owner_email,
            shopName: row.shop_name,
            upiId: row.upi_id || '',
            shopType: row.shop_type || 'General Store',
            ownerPin: row.owner_pin || '1234'
          };
          setShop(profile);
          localStorage.setItem('vyapar_shop_v2', JSON.stringify(profile));
          alert('Aapki dukaan pehle se cloud par maujood hai — saara data load kar diya gaya hai!');
          setAuthLoading(false);
          return;
        }

        if (!regShopName.trim()) {
          alert('Kripya apni Dukaan ka Naam darj karein.');
          setAuthLoading(false);
          return;
        }

        const inserted = await sbFetch('shops', {
          method: 'POST',
          body: JSON.stringify({
            owner_email: cleanId,
            shop_name: regShopName.trim(),
            upi_id: regUpi.trim(),
            shop_type: regShopType,
            owner_pin: regPin.trim() || '1234'
          })
        });

        const row = Array.isArray(inserted) ? inserted[0] : inserted;
        const profile: ShopProfile = {
          id: row.id,
          ownerEmail: row.owner_email,
          shopName: row.shop_name,
          upiId: row.upi_id || '',
          shopType: row.shop_type || regShopType,
          ownerPin: row.owner_pin || '1234'
        };
        setShop(profile);
        localStorage.setItem('vyapar_shop_v2', JSON.stringify(profile));
      }
    } catch (err: any) {
      alert('Cloud connection mein samasya aayi: ' + (err?.message || 'Internet check karein'));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    if (!confirm('Kya aap logout karna chahte hain? Aapka saara data cloud par surakshit hai.')) return;
    localStorage.removeItem('vyapar_shop_v2');
    setShop(null);
    setProducts([]);
    setBills([]);
    setUdhaarList([]);
    setWholesalers([]);
    setExpenses([]);
    setCart([]);
  };

  // ==========================================
  // PIN & SECURITY HANDLERS
  // ==========================================
  const triggerPinPrompt = (action: 'unlock_staff' | 'reveal_cost', itemKey?: string) => {
    setPinAction(action);
    setPendingRevealKey(itemKey || null);
    setPinInput('');
    setShowPinModal(true);
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    const expectedPin = shop?.ownerPin || '1234';
    if (pinInput === expectedPin) {
      if (pinAction === 'unlock_staff') {
        setIsStaffMode(false);
      } else if (pinAction === 'reveal_cost' && pendingRevealKey) {
        setRevealedCartKeys((prev) => ({ ...prev, [pendingRevealKey]: true }));
      }
      setShowPinModal(false);
      setPinInput('');
    } else {
      alert('Galat Owner PIN! Sahi 4-digit PIN darj karein.');
    }
  };

  // ==========================================
  // BILLING & STOCK CAP LOGIC
  // ==========================================
  const addToCart = (prod: Product, variant: Variant) => {
    if (variant.stock <= 0) {
      alert(`"${prod.name} (${variant.label})" abhi Out of Stock hai!`);
      return;
    }
    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.productId === prod.id && c.variantId === variant.id
      );
      if (existingIdx > -1) {
        const currentQty = prev[existingIdx].qty;
        if (currentQty >= variant.stock) {
          alert(`Stock Limit: Is item ke sirf ${variant.stock} pieces hi available hain!`);
          return prev;
        }
        const copy = [...prev];
        copy[existingIdx] = {
          ...copy[existingIdx],
          qty: currentQty + 1,
          maxStock: variant.stock
        };
        return copy;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          variantId: variant.id,
          variantLabel: variant.label,
          costPrice: variant.costPrice,
          sellPrice: variant.sellPrice,
          qty: 1,
          maxStock: variant.stock
        }
      ];
    });
  };

  const updateCartQty = (idx: number, delta: number) => {
    setCart((prev) => {
      const copy = [...prev];
      const item = copy[idx];
      const nextQty = item.qty + delta;
      if (nextQty <= 0) {
        copy.splice(idx, 1);
        return copy;
      }
      if (nextQty > item.maxStock) {
        alert(`Stock Limit: Available stock sirf ${item.maxStock} hai!`);
        return prev;
      }
      copy[idx] = { ...item, qty: nextQty };
      return copy;
    });
  };

  const updateCartSellPrice = (idx: number, newPrice: number) => {
    setCart((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], sellPrice: Math.max(0, newPrice) };
      return copy;
    });
  };

  const addQuickItemToCart = () => {
    const amt = Number(quickAmount);
    if (!amt || amt <= 0) return;
    setCart((prev) => [
      ...prev,
      {
        productId: 'quick_' + uid(),
        productName: quickTitle.trim() || 'Direct Sale Item',
        variantId: 'direct',
        variantLabel: 'Direct ₹',
        costPrice: 0,
        sellPrice: amt,
        qty: 1,
        maxStock: 9999
      }
    ]);
    setQuickAmount('');
    setQuickTitle('General Item');
    setShowQuickBill(false);
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.sellPrice * item.qty, 0);
  const cartProfit = cart.reduce(
    (sum, item) => sum + (item.sellPrice - item.costPrice) * item.qty,
    0
  );

  const handleCompleteBill = async () => {
    if (cart.length === 0) return;
    if (paymentMode === 'Udhaar' && !customerName.trim()) {
      alert('Udhaar bill banane ke liye Customer ka Naam likhna zaroori hai!');
      return;
    }

    // Final stock safety verification
    for (const cItem of cart) {
      if (!cItem.productId.startsWith('quick_')) {
        const prod = products.find((p) => p.id === cItem.productId);
        const variant = prod?.variants.find((v) => v.id === cItem.variantId);
        if (variant && cItem.qty > variant.stock) {
          alert(`Stock kam pad gaya: "${cItem.productName}" ka available stock sirf ${variant.stock} hai.`);
          return;
        }
      }
    }

    const newBill: Bill = {
      id: 'BILL_' + uid(),
      dateStr: getDisplayDate(),
      isoDate: getTodayISO(),
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim(),
      items: cart.map((c) => ({
        productId: c.productId,
        productName: c.productName,
        variantId: c.variantId,
        variantLabel: c.variantLabel,
        costPrice: c.costPrice,
        sellPrice: c.sellPrice,
        qty: c.qty,
        returnedQty: 0
      })),
      totalAmount: cartTotal,
      totalProfit: cartProfit,
      paymentMode,
      returned: false
    };

    // Deduct Stock
    const updatedProducts = products.map((p) => {
      const matchingCartItems = cart.filter((c) => c.productId === p.id);
      if (matchingCartItems.length === 0) return p;
      return {
        ...p,
        updatedAt: Date.now(),
        variants: p.variants.map((v) => {
          const ci = matchingCartItems.find((m) => m.variantId === v.id);
          if (!ci) return v;
          return { ...v, stock: Math.max(0, v.stock - ci.qty) };
        })
      };
    });

    await saveProducts(updatedProducts);
    await upsertBill(newBill, [newBill, ...bills]);

    // Update Customer Udhaar if Udhaar payment
    if (paymentMode === 'Udhaar') {
      const cName = customerName.trim();
      const cPhone = customerPhone.trim();
      const existingIdx = udhaarList.findIndex(
        (u) => u.name.toLowerCase() === cName.toLowerCase()
      );
      const historyEntry: UdhaarHistoryEntry = {
        id: uid(),
        dateStr: getDisplayDate(),
        isoDate: getTodayISO(),
        type: 'udhaar',
        amount: cartTotal,
        note: `Bill #${newBill.id.slice(-5)}`
      };

      let nextUdhaar = [...udhaarList];
      if (existingIdx > -1) {
        const ex = nextUdhaar[existingIdx];
        nextUdhaar[existingIdx] = {
          ...ex,
          phone: cPhone || ex.phone,
          balance: ex.balance + cartTotal,
          lastUpdated: getDisplayDate(),
          history: [historyEntry, ...(ex.history || [])]
        };
      } else {
        nextUdhaar.unshift({
          id: 'UDH_' + uid(),
          name: cName,
          phone: cPhone,
          balance: cartTotal,
          lastUpdated: getDisplayDate(),
          history: [historyEntry]
        });
      }
      await saveUdhaarList(nextUdhaar);
    }

    setLastCompletedBill(newBill);
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setPaymentMode('Cash');
    setShowUpiQr(false);
    setRevealedCartKeys({});
  };

  // ==========================================
  // PARTIAL ITEM RETURN LOGIC
  // ==========================================
  const openReturnModal = (bill: Bill) => {
    const initial: Record<number, number> = {};
    bill.items.forEach((_, idx) => {
      initial[idx] = 0;
    });
    setReturnQtys(initial);
    setReturnBillModal(bill);
  };

  const handleConfirmPartialReturn = async () => {
    if (!returnBillModal) return;
    let refundAmount = 0;
    let refundProfit = 0;
    let anySelected = false;

    const updatedItems = returnBillModal.items.map((item, idx) => {
      const alreadyRet = item.returnedQty || 0;
      const maxReturnable = item.qty - alreadyRet;
      const toReturn = Math.min(maxReturnable, Math.max(0, returnQtys[idx] || 0));
      if (toReturn > 0) {
        anySelected = true;
        refundAmount += item.sellPrice * toReturn;
        refundProfit += (item.sellPrice - item.costPrice) * toReturn;
      }
      return {
        ...item,
        returnedQty: alreadyRet + toReturn
      };
    });

    if (!anySelected) {
      alert('Kam se kam 1 item ki return quantity select karein.');
      return;
    }

    const allReturned = updatedItems.every((it) => (it.returnedQty || 0) >= it.qty);

    // Restore stock for returned items
    const updatedProducts = products.map((p) => {
      const relevant = updatedItems
        .map((it, idx) => ({ it, toReturn: returnQtys[idx] || 0 }))
        .filter((x) => x.it.productId === p.id && x.toReturn > 0);
      if (relevant.length === 0) return p;
      return {
        ...p,
        updatedAt: Date.now(),
        variants: p.variants.map((v) => {
          const match = relevant.find((r) => r.it.variantId === v.id);
          if (!match) return v;
          return { ...v, stock: v.stock + match.toReturn };
        })
      };
    });

    const updatedBill: Bill = {
      ...returnBillModal,
      items: updatedItems,
      totalAmount: Math.max(0, returnBillModal.totalAmount - refundAmount),
      totalProfit: Math.max(0, returnBillModal.totalProfit - refundProfit),
      returned: allReturned
    };

    await saveProducts(updatedProducts);
    await upsertBill(
      updatedBill,
      bills.map((b) => (b.id === updatedBill.id ? updatedBill : b))
    );

    // If original bill was Udhaar, reduce customer's balance automatically
    if (returnBillModal.paymentMode === 'Udhaar' && refundAmount > 0) {
      const idx = udhaarList.findIndex(
        (u) => u.name.toLowerCase() === returnBillModal.customerName.toLowerCase()
      );
      if (idx > -1) {
        const nextUdhaar = [...udhaarList];
        const cust = nextUdhaar[idx];
        nextUdhaar[idx] = {
          ...cust,
          balance: Math.max(0, cust.balance - refundAmount),
          lastUpdated: getDisplayDate(),
          history: [
            {
              id: uid(),
              dateStr: getDisplayDate(),
              isoDate: getTodayISO(),
              type: 'jama',
              amount: refundAmount,
              note: `Item Return (Bill #${returnBillModal.id.slice(-5)})`
            },
            ...(cust.history || [])
          ]
        };
        await saveUdhaarList(nextUdhaar);
      }
    }

    setReturnBillModal(null);
    alert(`₹${refundAmount} ke items successfully return ho gaye aur stock wapas add kar diya gaya!`);
  };

  // ==========================================
  // STOCK ADD / EDIT HANDLERS
  // ==========================================
  const openNewProductModal = () => {
    setEditingProduct(null);
    setProdName('');
    setProdCategory('General');
    setProdPhoto('');
    setProdDeadDays('60');
    setProdVariants([
      { id: uid(), label: 'Standard', costPrice: 0, sellPrice: 0, stock: 1, minAlert: 2 }
    ]);
    setShowProductModal(true);
  };

  const openEditProductModal = (prod: Product) => {
    setEditingProduct(prod);
    setProdName(prod.name);
    setProdCategory(prod.category);
    setProdPhoto(prod.photoUrl || '');
    setProdDeadDays(String(prod.deadStockDays || 60));
    setProdVariants(prod.variants.map((v) => ({ ...v })));
    setShowProductModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return alert('Item ka naam likhna zaroori hai.');
    const cleanVariants = prodVariants.filter((v) => v.label.trim() !== '');
    if (cleanVariants.length === 0) return alert('Kam se kam ek Size / Variant add karein.');

    const deadDaysNum = Math.max(1, Number(prodDeadDays) || 60);

    let updated: Product[];
    if (editingProduct) {
      updated = products.map((p) =>
        p.id === editingProduct.id
          ? {
              ...p,
              name: prodName.trim(),
              category: prodCategory.trim() || 'General',
              photoUrl: prodPhoto,
              variants: cleanVariants,
              deadStockDays: deadDaysNum,
              updatedAt: Date.now()
            }
          : p
      );
    } else {
      updated = [
        {
          id: 'PROD_' + uid(),
          name: prodName.trim(),
          category: prodCategory.trim() || 'General',
          photoUrl: prodPhoto,
          variants: cleanVariants,
          deadStockDays: deadDaysNum,
          updatedAt: Date.now()
        },
        ...products
      ];
    }

    await saveProducts(updated);
    setShowProductModal(false);
  };

  // ==========================================
  // KHATA (CUSTOMER & WHOLESALER) HANDLERS
  // ==========================================
  const handleAddManualUdhaar = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(newCustAmount);
    if (!newCustName.trim() || !amt || amt <= 0) return;

    const existingIdx = udhaarList.findIndex(
      (u) => u.name.toLowerCase() === newCustName.trim().toLowerCase()
    );
    const entry: UdhaarHistoryEntry = {
      id: uid(),
      dateStr: getDisplayDate(),
      isoDate: getTodayISO(),
      type: 'udhaar',
      amount: amt,
      note: 'Manual Khata Entry'
    };

    let next = [...udhaarList];
    if (existingIdx > -1) {
      const ex = next[existingIdx];
      next[existingIdx] = {
        ...ex,
        phone: newCustPhone.trim() || ex.phone,
        balance: ex.balance + amt,
        lastUpdated: getDisplayDate(),
        history: [entry, ...(ex.history || [])]
      };
    } else {
      next.unshift({
        id: 'UDH_' + uid(),
        name: newCustName.trim(),
        phone: newCustPhone.trim(),
        balance: amt,
        lastUpdated: getDisplayDate(),
        history: [entry]
      });
    }

    await saveUdhaarList(next);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustAmount('');
    setShowNewUdhaarModal(false);
  };

  const handleCustomerJama = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jamaCustomer) return;
    const amt = Number(jamaAmount);
    if (!amt || amt <= 0) return;

    const entry: UdhaarHistoryEntry = {
      id: uid(),
      dateStr: getDisplayDate(),
      isoDate: getTodayISO(),
      type: 'jama',
      amount: amt,
      note: jamaNote.trim() || 'Cash / UPI Jama'
    };

    const next = udhaarList.map((u) =>
      u.id === jamaCustomer.id
        ? {
            ...u,
            balance: Math.max(0, u.balance - amt),
            lastUpdated: getDisplayDate(),
            history: [entry, ...(u.history || [])]
          }
        : u
    );

    await saveUdhaarList(next);
    setJamaCustomer(null);
    setJamaAmount('');
    setJamaNote('');
  };

  const handleAddWholesaler = async (e: React.FormEvent) => {
    e.preventDefault();
    const bAmt = Number(wsBillAmt);
    const pAmt = Number(wsPaidAmt) || 0;
    if (!wsDealer.trim() || !bAmt || bAmt <= 0) return;

    const initialPayments: WholesalerPaymentEntry[] =
      pAmt > 0
        ? [
            {
              id: uid(),
              dateStr: getDisplayDate(),
              isoDate: getTodayISO(),
              amount: pAmt,
              mode: 'Cash',
              note: 'Advance / Initial Payment'
            }
          ]
        : [];

    const entry: WholesalerEntry = {
      id: 'WS_' + uid(),
      dealerName: wsDealer.trim(),
      dateStr: getDisplayDate(),
      billAmount: bAmt,
      paidAmount: pAmt,
      note: wsNote.trim(),
      billPhotoUrl: wsPhoto,
      payments: initialPayments
    };

    await saveWholesalers([entry, ...wholesalers]);
    setWsDealer('');
    setWsBillAmt('');
    setWsPaidAmt('');
    setWsNote('');
    setWsPhoto('');
    setShowWholesalerModal(false);
  };

  const handlePayWholesalerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payWholesaler) return;
    const amt = Number(wsPayAmt);
    if (!amt || amt <= 0) return;

    const paymentRecord: WholesalerPaymentEntry = {
      id: uid(),
      dateStr: getDisplayDate(),
      isoDate: getTodayISO(),
      amount: amt,
      mode: wsPayMode,
      note: wsPayNote.trim() || 'Dealer Payment'
    };

    const next = wholesalers.map((w) =>
      w.id === payWholesaler.id
        ? {
            ...w,
            paidAmount: w.paidAmount + amt,
            payments: [paymentRecord, ...(w.payments || [])]
          }
        : w
    );

    await saveWholesalers(next);
    setPayWholesaler(null);
    setWsPayAmt('');
    setWsPayNote('');
  };

  // ==========================================
  // EXPENSE HANDLER
  // ==========================================
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expTitle.trim() || !amt || amt <= 0) return;
    const newExp: Expense = {
      id: 'EXP_' + uid(),
      dateStr: getDisplayDate(),
      isoDate: getTodayISO(),
      title: expTitle.trim(),
      amount: amt
    };
    await saveExpenses([newExp, ...expenses]);
    setExpTitle('');
    setExpAmount('');
    setShowExpenseModal(false);
  };

  // ==========================================
  // AI VOICE ("BOLKAR HISAAB")
  // ==========================================
  const startVoiceRecognition = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Aapke browser mein direct mic support nahi hai. Neeche box mein type karke use karein.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'hi-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setVoiceText(transcript);
      processVoiceCommand(transcript);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const processVoiceCommand = async (text: string) => {
    if (!text.trim()) return;
    setVoiceProcessing(true);
    setVoicePreview(null);

    try {
      const prompt = `You are an Indian shop accounting assistant. Extract structured JSON from this Hindi/Hinglish voice command: "${text}".
Return ONLY valid JSON with these keys:
- "action": "udhaar" | "sale" | "expense" | "jama"
- "partyName": string (customer name or item/expense title)
- "amount": number
- "paymentMode": "Cash" | "UPI" | "Udhaar"
- "note": short summary in Hindi/English`;

      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parts: [{ text: prompt }] })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI error');
      setVoicePreview(data.result);
    } catch (err: any) {
      alert('Voice AI Error: ' + (err?.message || 'Dobara koshish karein'));
    } finally {
      setVoiceProcessing(false);
    }
  };

  const confirmVoiceEntry = async () => {
    if (!voicePreview) return;
    const amt = Number(voicePreview.amount) || 0;
    const party = (voicePreview.partyName || 'Entry').trim();
    if (amt <= 0) return;

    if (voicePreview.action === 'udhaar') {
      const idx = udhaarList.findIndex((u) => u.name.toLowerCase() === party.toLowerCase());
      const hEntry: UdhaarHistoryEntry = {
        id: uid(),
        dateStr: getDisplayDate(),
        isoDate: getTodayISO(),
        type: 'udhaar',
        amount: amt,
        note: 'Voice Entry'
      };
      let next = [...udhaarList];
      if (idx > -1) {
        next[idx] = {
          ...next[idx],
          balance: next[idx].balance + amt,
          lastUpdated: getDisplayDate(),
          history: [hEntry, ...(next[idx].history || [])]
        };
      } else {
        next.unshift({
          id: 'UDH_' + uid(),
          name: party,
          phone: '',
          balance: amt,
          lastUpdated: getDisplayDate(),
          history: [hEntry]
        });
      }
      await saveUdhaarList(next);
    } else if (voicePreview.action === 'jama') {
      const idx = udhaarList.findIndex((u) => u.name.toLowerCase() === party.toLowerCase());
      if (idx > -1) {
        const next = [...udhaarList];
        next[idx] = {
          ...next[idx],
          balance: Math.max(0, next[idx].balance - amt),
          lastUpdated: getDisplayDate(),
          history: [
            {
              id: uid(),
              dateStr: getDisplayDate(),
              isoDate: getTodayISO(),
              type: 'jama',
              amount: amt,
              note: 'Voice Jama'
            },
            ...(next[idx].history || [])
          ]
        };
        await saveUdhaarList(next);
      }
    } else if (voicePreview.action === 'expense') {
      const newExp: Expense = {
        id: 'EXP_' + uid(),
        dateStr: getDisplayDate(),
        isoDate: getTodayISO(),
        title: party,
        amount: amt
      };
      await saveExpenses([newExp, ...expenses]);
    } else {
      const newBill: Bill = {
        id: 'BILL_' + uid(),
        dateStr: getDisplayDate(),
        isoDate: getTodayISO(),
        customerName: 'Walk-in Customer',
        customerPhone: '',
        items: [
          {
            productId: 'voice_' + uid(),
            productName: party,
            variantId: 'voice',
            variantLabel: 'Voice',
            costPrice: 0,
            sellPrice: amt,
            qty: 1,
            returnedQty: 0
          }
        ],
        totalAmount: amt,
        totalProfit: 0,
        paymentMode: voicePreview.paymentMode === 'UPI' ? 'UPI' : 'Cash',
        returned: false
      };
      await upsertBill(newBill, [newBill, ...bills]);
    }

    setShowVoiceModal(false);
    setVoiceText('');
    setVoicePreview(null);
  };

  // ==========================================
  // AI PARCHA / WHOLESALE BILL SCAN
  // ==========================================
  const handleScanBillPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanLoading(true);
    setScannedBillData(null);

    try {
      const dataUrl = await compressImage(file, 1024);
      setScanPhotoPreview(dataUrl);
      const base64Data = dataUrl.split(',')[1];

      const prompt = `Read this wholesale purchase bill/parcha image carefully. Extract JSON with:
{
  "dealerName": "Supplier/Agency Name",
  "totalAmount": number,
  "items": [
    {
      "name": "Product Name",
      "variant": "Size/Pack (e.g. Size 8, 1kg, Standard)",
      "qty": number,
      "costPrice": number,
      "suggestedSellPrice": number
    }
  ]
}
If suggestedSellPrice is not written on bill, estimate costPrice * 1.25 rounded to nearest 10. Return ONLY valid JSON.`;

      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parts: [
            { text: prompt },
            { inlineData: { mimeType: 'image/jpeg', data: base64Data } }
          ]
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Scan failed');

      // Attach previous cost price comparison
      const enrichedItems = (data.result?.items || []).map((it: any) => {
        const existingProd = products.find(
          (p) => p.name.toLowerCase() === (it.name || '').toLowerCase()
        );
        const existingVar = existingProd?.variants.find(
          (v) => v.label.toLowerCase() === (it.variant || '').toLowerCase()
        ) || existingProd?.variants[0];
        return {
          ...it,
          prevCost: existingVar ? existingVar.costPrice : null
        };
      });

      setScannedBillData({
        dealerName: data.result?.dealerName || 'Wholesaler',
        totalAmount: Number(data.result?.totalAmount) || 0,
        items: enrichedItems
      });
    } catch (err: any) {
      alert('Parcha Scan Error: ' + (err?.message || 'Photo clear nahi hai'));
    } finally {
      setScanLoading(false);
    }
  };

  const confirmScannedBill = async () => {
    if (!scannedBillData) return;

    let updatedProducts = [...products];
    for (const item of scannedBillData.items) {
      const iName = (item.name || 'Item').trim();
      const iVar = (item.variant || 'Standard').trim();
      const qty = Number(item.qty) || 1;
      const cPrice = Number(item.costPrice) || 0;
      const sPrice = Number(item.suggestedSellPrice) || Math.round(cPrice * 1.25);

      const pIdx = updatedProducts.findIndex(
        (p) => p.name.toLowerCase() === iName.toLowerCase()
      );
      if (pIdx > -1) {
        const prod = updatedProducts[pIdx];
        const vIdx = prod.variants.findIndex(
          (v) => v.label.toLowerCase() === iVar.toLowerCase()
        );
        const nextVars = [...prod.variants];
        if (vIdx > -1) {
          nextVars[vIdx] = {
            ...nextVars[vIdx],
            costPrice: cPrice || nextVars[vIdx].costPrice,
            sellPrice: sPrice || nextVars[vIdx].sellPrice,
            stock: nextVars[vIdx].stock + qty
          };
        } else {
          nextVars.push({
            id: uid(),
            label: iVar,
            costPrice: cPrice,
            sellPrice: sPrice,
            stock: qty,
            minAlert: 2
          });
        }
        updatedProducts[pIdx] = { ...prod, variants: nextVars, updatedAt: Date.now() };
      } else {
        updatedProducts.unshift({
          id: 'PROD_' + uid(),
          name: iName,
          category: 'General',
          photoUrl: '',
          deadStockDays: 60,
          updatedAt: Date.now(),
          variants: [
            {
              id: uid(),
              label: iVar,
              costPrice: cPrice,
              sellPrice: sPrice,
              stock: qty,
              minAlert: 2
            }
          ]
        });
      }
    }

    await saveProducts(updatedProducts);

    const wsEntry: WholesalerEntry = {
      id: 'WS_' + uid(),
      dealerName: scannedBillData.dealerName,
      dateStr: getDisplayDate(),
      billAmount: scannedBillData.totalAmount,
      paidAmount: 0,
      note: `AI Parcha Scan (${scannedBillData.items.length} items)`,
      billPhotoUrl: scanPhotoPreview,
      payments: []
    };
    await saveWholesalers([wsEntry, ...wholesalers]);

    setShowScanModal(false);
    setScannedBillData(null);
    setScanPhotoPreview('');
    alert('Saare items Stock mein add ho gaye aur Wholesaler Khata update ho gaya!');
  };

  // ==========================================
  // ANALYTICS & GALLA CALCULATIONS (POINT 4 & 5)
  // ==========================================
  const todayISO = getTodayISO();
  const todaysBills = bills.filter((b) => b.isoDate === todayISO);

  const todayCashSales = todaysBills
    .filter((b) => b.paymentMode === 'Cash')
    .reduce((s, b) => s + b.totalAmount, 0);

  const todayUpiSales = todaysBills
    .filter((b) => b.paymentMode === 'UPI')
    .reduce((s, b) => s + b.totalAmount, 0);

  const todayUdhaarSales = todaysBills
    .filter((b) => b.paymentMode === 'Udhaar')
    .reduce((s, b) => s + b.totalAmount, 0);

  // Point 4: Aaj Ki Total Bikri = Cash + UPI + Udhaar sales
  const todayTotalSales = todayCashSales + todayUpiSales + todayUdhaarSales;

  // Point 4: Gross Margin includes Udhaar sales margin on the same day
  const todayGrossProfit = todaysBills.reduce((s, b) => s + (b.totalProfit || 0), 0);
  const todaysExpenses = expenses.filter((e) => e.isoDate === todayISO);
  const todayTotalExpense = todaysExpenses.reduce((s, e) => s + e.amount, 0);
  const todayNetProfit = todayGrossProfit - todayTotalExpense;

  // Point 4: Today's Sold Items & Item-wise Profit Breakdown
  const todaySoldItemsMap = new Map<
    string,
    { name: string; variant: string; qty: number; revenue: number; profit: number }
  >();
  todaysBills.forEach((b) => {
    b.items.forEach((it) => {
      const netQty = it.qty - (it.returnedQty || 0);
      if (netQty <= 0) return;
      const key = `${it.productName}__${it.variantLabel}`;
      const existing = todaySoldItemsMap.get(key) || {
        name: it.productName,
        variant: it.variantLabel,
        qty: 0,
        revenue: 0,
        profit: 0
      };
      existing.qty += netQty;
      existing.revenue += it.sellPrice * netQty;
      existing.profit += (it.sellPrice - it.costPrice) * netQty;
      todaySoldItemsMap.set(key, existing);
    });
  });
  const todaySoldItemsList = Array.from(todaySoldItemsMap.values());

  // Point 5: Total Customer Udhaar Collection (Jama) Today
  const todayUdhaarCollection = udhaarList.reduce((total, cust) => {
    const custTodayJama = (cust.history || [])
      .filter((h) => h.type === 'jama' && h.isoDate === todayISO)
      .reduce((s, h) => s + h.amount, 0);
    return total + custTodayJama;
  }, 0);

  // Stock Alerts (Custom Dead Stock Days)
  const lowStockCount = products.filter((p) =>
    p.variants.some((v) => v.stock <= v.minAlert)
  ).length;

  const deadStockCount = products.filter((p) => {
    const thresholdDays = p.deadStockDays || 60;
    const daysIdle = (Date.now() - (p.updatedAt || Date.now())) / (1000 * 60 * 60 * 24);
    return daysIdle >= thresholdDays && p.variants.some((v) => v.stock > 0);
  }).length;

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.category.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (stockFilter === 'low') {
      return p.variants.some((v) => v.stock <= v.minAlert);
    }
    if (stockFilter === 'dead') {
      const thresholdDays = p.deadStockDays || 60;
      const daysIdle = (Date.now() - (p.updatedAt || Date.now())) / (1000 * 60 * 60 * 24);
      return daysIdle >= thresholdDays && p.variants.some((v) => v.stock > 0);
    }
    return true;
  });

  // ==========================================
  // THEME CLASSES (POINT 6: DARK & LIGHT MODE)
  // ==========================================
  const bgMain = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900';
  const cardBg = darkMode
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const subText = darkMode ? 'text-slate-400' : 'text-slate-500';
  const inputBg = darkMode
    ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder-slate-400'
    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400';

  // ==========================================
  // ONBOARDING / LOGIN SCREEN (POINT 1: CLEAN LANGUAGE)
  // ==========================================
  if (!shop) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 ${bgMain}`}>
        <div className={`w-full max-w-md rounded-3xl border shadow-xl p-6 ${cardBg}`}>
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
                <Store className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">Local Vyapar OS</h1>
                <p className={`text-xs ${subText}`}>Smart Billing, Stock & Khata Manager</p>
              </div>
            </div>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`p-2.5 rounded-xl border ${inputBg}`}
              title="Switch Theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-200/60 dark:bg-slate-800 mb-5">
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className={`py-2 text-sm font-semibold rounded-xl transition ${
                authMode === 'register'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Register New Shop
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={`py-2 text-sm font-semibold rounded-xl transition ${
                authMode === 'login'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Existing Shop Login
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Mobile Number or Email ID *
              </label>
              <div className="relative">
                <Smartphone className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                <input
                  type="text"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="e.g. 9876543210 or shop@gmail.com"
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm ${inputBg}`}
                />
              </div>
            </div>

            {authMode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold mb-1">Shop / Business Name *</label>
                  <input
                    type="text"
                    required
                    value={regShopName}
                    onChange={(e) => setRegShopName(e.target.value)}
                    placeholder="e.g. Sharma Footwear & General Store"
                    className={`w-full px-4 py-2.5 rounded-xl border text-sm ${inputBg}`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Business Category</label>
                    <select
                      value={regShopType}
                      onChange={(e) => setRegShopType(e.target.value)}
                      className={`w-full px-3 py-2.5 rounded-xl border text-sm ${inputBg}`}
                    >
                      <option value="Footwear & Shoes">Footwear & Shoes</option>
                      <option value="Clothing & Garments">Clothing & Garments</option>
                      <option value="Kirana & Grocery">Kirana & Grocery</option>
                      <option value="Electronics & Mobile">Electronics & Mobile</option>
                      <option value="General Store">General Store</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Owner Security PIN</label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                      <input
                        type="text"
                        maxLength={4}
                        value={regPin}
                        onChange={(e) => setRegPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="1234"
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm ${inputBg}`}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Shop UPI ID (For Customer QR Payment)
                  </label>
                  <input
                    type="text"
                    value={regUpi}
                    onChange={(e) => setRegUpi(e.target.value)}
                    placeholder="e.g. yourshop@okaxis"
                    className={`w-full px-4 py-2.5 rounded-xl border text-sm ${inputBg}`}
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-lg transition flex items-center justify-center gap-2"
            >
              {authLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {authMode === 'register' ? 'Start My Digital Shop' : 'Login & Sync Data'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ==========================================
  // MAIN LOGGED-IN APPLICATION
  // ==========================================
  return (
    <div className={`min-h-screen pb-28 ${bgMain}`}>
      {/* TOP HEADER */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md px-4 py-3 ${
          darkMode ? 'bg-slate-900/90 border-slate-800' : 'bg-white/90 border-slate-200'
        }`}
      >
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-base truncate">{shop.shopName}</h1>
              <span
                className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium ${
                  syncStatus === 'synced'
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : syncStatus === 'syncing'
                    ? 'bg-amber-500/15 text-amber-500'
                    : 'bg-rose-500/15 text-rose-500'
                }`}
              >
                {syncStatus === 'offline' ? (
                  <CloudOff className="w-3 h-3" />
                ) : (
                  <Cloud className="w-3 h-3" />
                )}
                {syncStatus === 'synced' ? 'Synced' : syncStatus === 'syncing' ? 'Syncing' : 'Offline'}
              </span>
            </div>
            <p className={`text-xs truncate ${subText}`}>
              {shop.shopType} • {getDisplayDate()}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Dark / Light Mode Toggle (Point 6) */}
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`p-2 rounded-xl border transition ${inputBg}`}
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>

            {/* Staff / Owner Mode Lock */}
            <button
              onClick={() => {
                if (isStaffMode) {
                  triggerPinPrompt('unlock_staff');
                } else {
                  setIsStaffMode(true);
                  setRevealedCartKeys({});
                }
              }}
              className={`flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold border transition ${
                isStaffMode
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-500'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600'
              }`}
            >
              {isStaffMode ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              {isStaffMode ? 'Staff Mode' : 'Owner'}
            </button>

            <button
              onClick={handleLogout}
              className={`p-2 rounded-xl border ${inputBg}`}
              title="Logout"
            >
              <LogOut className="w-4 h-4 text-rose-500" />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT CONTAINER */}
      <main className="max-w-3xl mx-auto p-4 space-y-4">
        {/* ==========================================
            TAB 1: BILLING
            ========================================== */}
        {activeTab === 'billing' && (
          <div className="space-y-4">
            {/* Search + Quick Actions */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search item by name or category..."
                  className={`w-full pl-10 pr-4 py-2.5 rounded-2xl border text-sm ${inputBg}`}
                />
              </div>
              <button
                onClick={() => setShowQuickBill(!showQuickBill)}
                className="px-3.5 py-2.5 rounded-2xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1 shadow"
              >
                <Plus className="w-4 h-4" /> Direct ₹
              </button>
              <button
                onClick={() => setShowRecentBills(!showRecentBills)}
                className={`px-3.5 py-2.5 rounded-2xl border text-xs font-semibold flex items-center gap-1 ${cardBg}`}
              >
                <Receipt className="w-4 h-4 text-indigo-500" /> Bills ({bills.length})
              </button>
            </div>

            {/* Direct ₹ Quick Item Box */}
            {showQuickBill && (
              <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-500">
                    Quick Unlisted Item Billing
                  </span>
                  <button onClick={() => setShowQuickBill(false)}>
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    placeholder="Item Name"
                    className={`col-span-2 px-3 py-2 rounded-xl border text-sm ${inputBg}`}
                  />
                  <input
                    type="number"
                    value={quickAmount}
                    onChange={(e) => setQuickAmount(e.target.value)}
                    placeholder="Amount ₹"
                    className={`px-3 py-2 rounded-xl border text-sm ${inputBg}`}
                  />
                </div>
                <button
                  onClick={addQuickItemToCart}
                  className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Add to Bill
                </button>
              </div>
            )}

            {/* Recent Bills & Partial Return Section (Point 2) */}
            {showRecentBills && (
              <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm">Recent Bills & Item Return</h3>
                  <button onClick={() => setShowRecentBills(false)}>
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                {bills.length === 0 ? (
                  <p className={`text-xs ${subText}`}>Abhi tak koi bill nahi bana hai.</p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto">
                    {bills.slice(0, 15).map((b) => (
                      <div
                        key={b.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                          darkMode ? 'bg-slate-800/70 border-slate-700' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm truncate">{b.customerName}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-500 font-semibold">
                              {b.paymentMode}
                            </span>
                            {b.returned && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 font-semibold">
                                Returned
                              </span>
                            )}
                          </div>
                          <p className={`text-xs ${subText}`}>
                            {b.dateStr} •{' '}
                            {b.items
                              .map(
                                (it) =>
                                  `${it.productName} (${it.qty - (it.returnedQty || 0)}/${it.qty})`
                              )
                              .join(', ')}
                          </p>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <div className="font-bold text-sm">₹{b.totalAmount}</div>
                          {!b.returned && (
                            <button
                              onClick={() => openReturnModal(b)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500 text-[11px] font-semibold hover:bg-rose-500/25"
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
            )}

            {/* Product Selection Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {products
                .filter((p) => p.name.toLowerCase().includes(searchQuery.toLowerCase()))
                .slice(0, 12)
                .map((prod) => (
                  <div key={prod.id} className={`p-3.5 rounded-2xl border space-y-2.5 ${cardBg}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-sm">{prod.name}</h3>
                        <p className={`text-[11px] ${subText}`}>{prod.category}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {prod.variants.map((v) => {
                        const outOfStock = v.stock <= 0;
                        return (
                          <button
                            key={v.id}
                            disabled={outOfStock}
                            onClick={() => addToCart(prod, v)}
                            className={`px-2.5 py-1.5 rounded-xl border text-left transition ${
                              outOfStock
                                ? 'opacity-45 cursor-not-allowed border-rose-300 bg-rose-500/10'
                                : darkMode
                                ? 'bg-slate-800 border-slate-700 hover:border-indigo-500'
                                : 'bg-slate-50 border-slate-200 hover:border-indigo-500'
                            }`}
                          >
                            <div className="text-xs font-semibold">
                              {v.label} • ₹{v.sellPrice}
                            </div>
                            <div
                              className={`text-[10px] font-medium ${
                                outOfStock
                                  ? 'text-rose-500'
                                  : v.stock <= v.minAlert
                                  ? 'text-amber-500'
                                  : 'text-emerald-500'
                              }`}
                            >
                              {outOfStock ? 'Out of Stock' : `Stock: ${v.stock}`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>

            {/* Active Cart & Checkout Box */}
            {cart.length > 0 && (
              <div className={`p-4 rounded-3xl border-2 border-indigo-500/40 shadow-lg space-y-4 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-base flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-indigo-500" /> Current Bill ({cart.length})
                  </h2>
                  <button
                    onClick={() => {
                      setCart([]);
                      setRevealedCartKeys({});
                    }}
                    className="text-xs text-rose-500 font-semibold"
                  >
                    Clear All
                  </button>
                </div>

                {/* Cart Items with Stock Cap + Secret Cost Price Lock (Point 2 & 3) */}
                <div className="space-y-2.5">
                  {cart.map((item, idx) => {
                    const itemKey = `${item.productId}_${item.variantId}_${idx}`;
                    const isCostVisible = Boolean(revealedCartKeys[itemKey]);
                    return (
                      <div
                        key={itemKey}
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                          darkMode ? 'bg-slate-800/70 border-slate-700' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-sm truncate">
                            {item.productName}{' '}
                            <span className={`text-xs font-normal ${subText}`}>
                              ({item.variantLabel})
                            </span>
                          </div>

                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <div className="flex items-center gap-1 text-xs">
                              <span className={subText}>Rate ₹</span>
                              <input
                                type="number"
                                value={item.sellPrice}
                                onChange={(e) => updateCartSellPrice(idx, Number(e.target.value))}
                                className={`w-16 px-2 py-0.5 rounded-lg border text-xs font-semibold ${inputBg}`}
                              />
                            </div>

                            {/* Secret Cost Rate Peek Button (Point 3) */}
                            {item.costPrice > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isCostVisible) {
                                    setRevealedCartKeys((prev) => ({ ...prev, [itemKey]: false }));
                                  } else {
                                    triggerPinPrompt('reveal_cost', itemKey);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-600 text-[11px] font-semibold"
                                title="Verify Owner PIN to check Cost Price before giving discount"
                              >
                                {isCostVisible ? (
                                  <>
                                    <EyeOff className="w-3 h-3" /> Cost: ₹{item.costPrice}
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" /> Cost PIN
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Quantity Controls capped at maxStock */}
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => updateCartQty(idx, -1)}
                            className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 font-bold text-sm"
                          >
                            -
                          </button>
                          <span className="w-6 text-center font-bold text-sm">{item.qty}</span>
                          <button
                            onClick={() => updateCartQty(idx, 1)}
                            disabled={item.qty >= item.maxStock}
                            className={`w-7 h-7 rounded-lg font-bold text-sm ${
                              item.qty >= item.maxStock
                                ? 'bg-slate-200/50 text-slate-400 cursor-not-allowed'
                                : 'bg-indigo-600 text-white'
                            }`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Customer Details & Payment Mode */}
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={
                      paymentMode === 'Udhaar' ? 'Customer Name (Required)*' : 'Customer Name (Optional)'
                    }
                    className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
                  />
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="WhatsApp / Mobile No."
                    className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(['Cash', 'UPI', 'Udhaar'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setPaymentMode(mode);
                        setShowUpiQr(mode === 'UPI');
                      }}
                      className={`py-2 rounded-xl text-xs font-bold border transition ${
                        paymentMode === mode
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : `${inputBg}`
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                {/* Dynamic UPI QR Code */}
                {showUpiQr && shop.upiId && (
                  <div className="p-3 rounded-2xl bg-white text-slate-900 border flex flex-col items-center gap-2">
                    <p className="text-xs font-bold">Scan & Pay ₹{cartTotal}</p>
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                        `upi://pay?pa=${shop.upiId}&pn=${shop.shopName}&am=${cartTotal}&cu=INR`
                      )}`}
                      alt="UPI QR"
                      className="w-36 h-36"
                    />
                    <p className="text-[11px] text-slate-500">{shop.upiId}</p>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <span className={`text-xs ${subText}`}>Grand Total</span>
                    <div className="text-2xl font-extrabold text-indigo-600">₹{cartTotal}</div>
                  </div>
                  <button
                    onClick={handleCompleteBill}
                    className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-lg flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" /> Complete Bill
                  </button>
                </div>
              </div>
            )}

            {/* Completed Bill Receipt + WhatsApp Share */}
            {lastCompletedBill && (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-emerald-600">
                    Bill Saved! (₹{lastCompletedBill.totalAmount} • {lastCompletedBill.paymentMode})
                  </p>
                  <p className={`text-xs ${subText}`}>{lastCompletedBill.customerName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`https://wa.me/${lastCompletedBill.customerPhone.replace(/\D/g, '')}?text=${encodeURIComponent(
                      `*${shop.shopName}*\nDate: ${lastCompletedBill.dateStr}\nCustomer: ${
                        lastCompletedBill.customerName
                      }\nItems:\n${lastCompletedBill.items
                        .map((i) => `- ${i.productName} (${i.variantLabel}) x${i.qty} = ₹${i.sellPrice * i.qty}`)
                        .join('\n')}\n*Total: ₹${lastCompletedBill.totalAmount}* (${
                        lastCompletedBill.paymentMode
                      })\nThank you for shopping!`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5" /> WhatsApp
                  </a>
                  <button onClick={() => setLastCompletedBill(null)}>
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==========================================
            TAB 2: STOCK INVENTORY
            ========================================== */}
        {activeTab === 'stock' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <button
                  onClick={() => setStockFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                    stockFilter === 'all' ? 'bg-indigo-600 text-white' : cardBg
                  }`}
                >
                  All ({products.length})
                </button>
                <button
                  onClick={() => setStockFilter('low')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                    stockFilter === 'low' ? 'bg-amber-500 text-white' : cardBg
                  }`}
                >
                  Low Stock ({lowStockCount})
                </button>
                <button
                  onClick={() => setStockFilter('dead')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                    stockFilter === 'dead' ? 'bg-rose-500 text-white' : cardBg
                  }`}
                >
                  Dead Stock ({deadStockCount})
                </button>
              </div>

              <button
                onClick={openNewProductModal}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1 shadow"
              >
                <Plus className="w-4 h-4" /> Add Item
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter stock items..."
                className={`w-full pl-10 pr-4 py-2 rounded-xl border text-sm ${inputBg}`}
              />
            </div>

            <div className="space-y-3">
              {filteredProducts.map((prod) => {
                const daysIdle = Math.floor(
                  (Date.now() - (prod.updatedAt || Date.now())) / (1000 * 60 * 60 * 24)
                );
                const isDead = daysIdle >= (prod.deadStockDays || 60);

                return (
                  <div key={prod.id} className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm">{prod.name}</h3>
                          {isDead && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 font-semibold">
                              Dead Stock ({daysIdle}d / {prod.deadStockDays || 60}d limit)
                            </span>
                          )}
                        </div>
                        <p className={`text-xs ${subText}`}>
                          {prod.category} • Dead Stock Alert: {prod.deadStockDays || 60} days
                        </p>
                      </div>
                      <button
                        onClick={() => openEditProductModal(prod)}
                        className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {prod.variants.map((v) => (
                        <div
                          key={v.id}
                          className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                            darkMode ? 'bg-slate-800/70 border-slate-700' : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div>
                            <span className="font-bold">{v.label}</span>
                            <div className={subText}>
                              Sell: ₹{v.sellPrice}{' '}
                              {!isStaffMode && <span>• Cost: ₹{v.costPrice}</span>}
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-lg font-bold ${
                              v.stock <= 0
                                ? 'bg-rose-500/15 text-rose-500'
                                : v.stock <= v.minAlert
                                ? 'bg-amber-500/15 text-amber-500'
                                : 'bg-emerald-500/15 text-emerald-600'
                            }`}
                          >
                            {v.stock} pcs
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==========================================
            TAB 3: KHATA (CUSTOMER + WHOLESALER) (POINT 5)
            ========================================== */}
        {activeTab === 'khata' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800">
              <button
                onClick={() => setKhataSubTab('customer')}
                className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                  khataSubTab === 'customer' ? 'bg-indigo-600 text-white shadow' : ''
                }`}
              >
                <Users className="w-4 h-4" /> Customer Udhaar
              </button>
              <button
                onClick={() => setKhataSubTab('wholesaler')}
                className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                  khataSubTab === 'wholesaler' ? 'bg-indigo-600 text-white shadow' : ''
                }`}
              >
                <Truck className="w-4 h-4" /> Wholesaler Khata
              </button>
            </div>

            {khataSubTab === 'customer' ? (
              <div className="space-y-4">
                {/* Point 5: Today's Total Customer Collection (Vasooli) Card */}
                <div className="grid grid-cols-2 gap-3">
                  <div className={`p-3.5 rounded-2xl border ${cardBg}`}>
                    <span className={`text-[11px] font-semibold ${subText}`}>
                      Total Market Udhaar Baaki
                    </span>
                    <div className="text-xl font-extrabold text-rose-500 mt-0.5">
                      ₹{udhaarList.reduce((s, u) => s + u.balance, 0)}
                    </div>
                  </div>
                  <div className={`p-3.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10`}>
                    <span className="text-[11px] font-semibold text-emerald-600">
                      Aaj Ki Total Vasooli (Jama)
                    </span>
                    <div className="text-xl font-extrabold text-emerald-600 mt-0.5">
                      ₹{todayUdhaarCollection}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={udhaarSearch}
                    onChange={(e) => setUdhaarSearch(e.target.value)}
                    placeholder="Search customer..."
                    className={`flex-1 px-3.5 py-2 rounded-xl border text-sm ${inputBg}`}
                  />
                  <button
                    onClick={() => setShowNewUdhaarModal(true)}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Add Udhaar
                  </button>
                </div>

                <div className="space-y-2.5">
                  {udhaarList
                    .filter((u) => u.name.toLowerCase().includes(udhaarSearch.toLowerCase()))
                    .map((cust) => (
                      <div key={cust.id} className={`p-4 rounded-2xl border space-y-2.5 ${cardBg}`}>
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="font-bold text-sm">{cust.name}</h3>
                            <p className={`text-xs ${subText}`}>
                              {cust.phone || 'No mobile'} • Updated: {cust.lastUpdated}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className={`text-[10px] ${subText}`}>Baaki Balance</span>
                            <div className="text-lg font-extrabold text-rose-500">
                              ₹{cust.balance}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => {
                              setJamaCustomer(cust);
                              setJamaAmount('');
                              setJamaNote('');
                            }}
                            className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                          >
                            + Paisa Jama Karein
                          </button>
                          {cust.phone && cust.balance > 0 && (
                            <a
                              href={`https://wa.me/${cust.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                                `Namaste ${cust.name}, ${shop.shopName} par aapka ₹${cust.balance} udhaar baaki hai. Kripya jaldi jama kar dein.${
                                  shop.upiId ? ` UPI: ${shop.upiId}` : ''
                                }`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-2 rounded-xl bg-indigo-500/15 text-indigo-500 text-xs font-semibold"
                            >
                              Reminder
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ) : (
              /* WHOLESALER KHATA SUB-TAB (POINT 5: PAY WHOLESALER OPTION) */
              <div className="space-y-4">
                {isStaffMode ? (
                  <div className={`p-6 rounded-2xl border text-center space-y-2 ${cardBg}`}>
                    <Lock className="w-8 h-8 mx-auto text-amber-500" />
                    <p className="font-bold text-sm">Wholesaler Khata Owner PIN se Protected Hai</p>
                    <button
                      onClick={() => triggerPinPrompt('unlock_staff')}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                    >
                      Unlock Owner Mode
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => setShowScanModal(true)}
                        className="py-3 px-3 rounded-2xl bg-purple-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow"
                      >
                        <Camera className="w-4 h-4" /> AI Parcha Scan
                      </button>
                      <button
                        onClick={() => setShowWholesalerModal(true)}
                        className="py-3 px-3 rounded-2xl bg-indigo-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow"
                      >
                        <Plus className="w-4 h-4" /> Manual Dealer Bill
                      </button>
                    </div>

                    <div className="space-y-3">
                      {wholesalers.map((ws) => {
                        const pending = Math.max(0, ws.billAmount - ws.paidAmount);
                        return (
                          <div key={ws.id} className={`p-4 rounded-2xl border space-y-2.5 ${cardBg}`}>
                            <div className="flex items-start justify-between">
                              <div>
                                <h3 className="font-bold text-sm">{ws.dealerName}</h3>
                                <p className={`text-xs ${subText}`}>
                                  {ws.dateStr} {ws.note ? `• ${ws.note}` : ''}
                                </p>
                              </div>
                              <div className="text-right">
                                <span className={`text-[10px] ${subText}`}>Pending Baaki</span>
                                <div
                                  className={`text-base font-extrabold ${
                                    pending > 0 ? 'text-rose-500' : 'text-emerald-500'
                                  }`}
                                >
                                  ₹{pending}
                                </div>
                              </div>
                            </div>

                            <div className={`flex items-center justify-between text-xs ${subText}`}>
                              <span>Total Bill: ₹{ws.billAmount}</span>
                              <span>Paid: ₹{ws.paidAmount}</span>
                            </div>

                            {/* Point 5: Pay / Jama Money to Wholesaler */}
                            {pending > 0 && (
                              <button
                                onClick={() => {
                                  setPayWholesaler(ws);
                                  setWsPayAmt('');
                                  setWsPayNote('');
                                }}
                                className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1"
                              >
                                <IndianRupee className="w-3.5 h-3.5" /> Dealer Ko Paisa Jama Karein
                              </button>
                            )}

                            {ws.payments && ws.payments.length > 0 && (
                              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                                <p className={`text-[10px] font-semibold ${subText}`}>
                                  Payment History:
                                </p>
                                {ws.payments.map((p) => (
                                  <div
                                    key={p.id}
                                    className="flex items-center justify-between text-[11px]"
                                  >
                                    <span>
                                      {p.dateStr} ({p.mode}) {p.note ? `- ${p.note}` : ''}
                                    </span>
                                    <span className="font-bold text-emerald-500">₹{p.amount}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==========================================
            TAB 4: GALLA & PROFIT REPORT (POINT 4)
            ========================================== */}
        {activeTab === 'galla' && (
          <div className="space-y-4">
            {isStaffMode ? (
              <div className={`p-6 rounded-2xl border text-center space-y-2 ${cardBg}`}>
                <Lock className="w-8 h-8 mx-auto text-amber-500" />
                <p className="font-bold text-sm">Daily Galla & Net Profit Owner PIN se Locked Hai</p>
                <button
                  onClick={() => triggerPinPrompt('unlock_staff')}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Unlock with Owner PIN
                </button>
              </div>
            ) : (
              <>
                {/* Main Galla Summary Cards */}
                <div className="grid grid-cols-2 gap-3">
                  <div className={`p-4 rounded-2xl border ${cardBg}`}>
                    <span className={`text-xs font-semibold ${subText}`}>
                      Aaj Ki Total Bikri (Cash+UPI+Udhaar)
                    </span>
                    <div className="text-2xl font-extrabold text-indigo-600 mt-1">
                      ₹{todayTotalSales}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10">
                    <span className="text-xs font-semibold text-emerald-600">
                      Net Profit (Udhaar Margin Sahit)
                    </span>
                    <div className="text-2xl font-extrabold text-emerald-600 mt-1">
                      ₹{todayNetProfit}
                    </div>
                  </div>
                </div>

                {/* Payment Mode Breakdown */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className={`p-3 rounded-2xl border ${cardBg}`}>
                    <span className={`text-[11px] ${subText}`}>Cash Bikri</span>
                    <div className="text-base font-bold mt-0.5">₹{todayCashSales}</div>
                  </div>
                  <div className={`p-3 rounded-2xl border ${cardBg}`}>
                    <span className={`text-[11px] ${subText}`}>UPI Bikri</span>
                    <div className="text-base font-bold text-indigo-500 mt-0.5">₹{todayUpiSales}</div>
                  </div>
                  <div className={`p-3 rounded-2xl border ${cardBg}`}>
                    <span className={`text-[11px] ${subText}`}>Udhaar Diya</span>
                    <div className="text-base font-bold text-amber-500 mt-0.5">
                      ₹{todayUdhaarSales}
                    </div>
                  </div>
                </div>

                {/* Point 4: Today's Sold Items & Item-wise Profit Breakdown */}
                <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-emerald-500" /> Aaj Kya Bika & Item-Wise Profit
                    </h3>
                    <span className={`text-xs ${subText}`}>{todaySoldItemsList.length} items</span>
                  </div>

                  {todaySoldItemsList.length === 0 ? (
                    <p className={`text-xs ${subText}`}>Aaj abhi tak koi item nahi bika hai.</p>
                  ) : (
                    <div className="space-y-2">
                      {todaySoldItemsList.map((item, idx) => (
                        <div
                          key={idx}
                          className={`p-3 rounded-xl border flex items-center justify-between ${
                            darkMode
                              ? 'bg-slate-800/70 border-slate-700'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-sm">
                              {item.name}{' '}
                              <span className={`text-xs font-normal ${subText}`}>
                                ({item.variant})
                              </span>
                            </div>
                            <p className={`text-xs ${subText}`}>
                              Sold: {item.qty} pcs • Total Sale: ₹{item.revenue}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-emerald-600 font-semibold block">
                              Item Profit
                            </span>
                            <span className="font-extrabold text-sm text-emerald-600">
                              +₹{item.profit}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Shop Expenses Section */}
                <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-sm">Aaj Ke Kharche (Expenses)</h3>
                      <p className={`text-xs ${subText}`}>Total Expense: ₹{todayTotalExpense}</p>
                    </div>
                    <button
                      onClick={() => setShowExpenseModal(true)}
                      className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Kharcha
                    </button>
                  </div>

                  {todaysExpenses.map((ex) => (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between text-xs py-1.5 border-t border-slate-200 dark:border-slate-800"
                    >
                      <span>{ex.title}</span>
                      <span className="font-bold text-rose-500">-₹{ex.amount}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </main>

      {/* FLOATING AI VOICE BUTTON ("BOLKAR HISAAB") */}
      <button
        onClick={() => setShowVoiceModal(true)}
        className="fixed bottom-20 right-4 z-30 px-4 py-3 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xl flex items-center gap-2"
      >
        <Mic className="w-4 h-4" /> Bolkar Hisaab
      </button>

      {/* BOTTOM NAVIGATION BAR */}
      <nav
        className={`fixed bottom-0 inset-x-0 z-30 border-t px-2 py-2 ${
          darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="max-w-3xl mx-auto grid grid-cols-4 gap-1">
          {[
            { id: 'billing', label: 'Billing', icon: ShoppingBag },
            { id: 'stock', label: 'Stock', icon: Package },
            { id: 'khata', label: 'Khata', icon: BookOpen },
            { id: 'galla', label: 'Galla', icon: Wallet }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex flex-col items-center py-1.5 rounded-xl text-xs font-semibold transition ${
                  active ? 'text-indigo-600 bg-indigo-500/10' : subText
                }`}
              >
                <Icon className="w-5 h-5 mb-0.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* ==========================================
          MODALS
          ========================================== */}

      {/* 1. OWNER PIN VERIFICATION MODAL (STAFF UNLOCK OR COST RATE PEEK) */}
      {showPinModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleVerifyPin} className={`w-full max-w-xs p-5 rounded-3xl border space-y-4 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-amber-500" />
                {pinAction === 'reveal_cost' ? 'View Cost Rate (Owner PIN)' : 'Enter Owner PIN'}
              </h3>
              <button type="button" onClick={() => setShowPinModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <input
              type="password"
              maxLength={4}
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className={`w-full text-center tracking-[0.5em] text-xl font-bold py-3 rounded-2xl border ${inputBg}`}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm"
            >
              Verify PIN
            </button>
          </form>
        </div>
      )}

      {/* 2. PARTIAL ITEM RETURN MODAL (POINT 2) */}
      {returnBillModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className={`w-full max-w-md p-5 rounded-3xl border space-y-4 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">Select Items to Return</h3>
                <p className={`text-xs ${subText}`}>
                  Bill: {returnBillModal.customerName} ({returnBillModal.dateStr})
                </p>
              </div>
              <button onClick={() => setReturnBillModal(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {returnBillModal.items.map((item, idx) => {
                const maxRet = item.qty - (item.returnedQty || 0);
                if (maxRet <= 0) return null;
                const selQty = returnQtys[idx] || 0;
                return (
                  <div
                    key={idx}
                    className={`p-3 rounded-2xl border flex items-center justify-between ${
                      darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-sm">
                        {item.productName} ({item.variantLabel})
                      </div>
                      <p className={`text-xs ${subText}`}>
                        Purchased: {maxRet} pcs • Rate: ₹{item.sellPrice}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setReturnQtys((p) => ({ ...p, [idx]: Math.max(0, selQty - 1) }))
                        }
                        className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 font-bold"
                      >
                        -
                      </button>
                      <span className="w-6 text-center font-bold text-sm">{selQty}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setReturnQtys((p) => ({ ...p, [idx]: Math.min(maxRet, selQty + 1) }))
                        }
                        className="w-7 h-7 rounded-lg bg-rose-600 text-white font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              onClick={handleConfirmPartialReturn}
              className="w-full py-3 rounded-2xl bg-rose-600 text-white font-bold text-sm"
            >
              Confirm Return & Restore Stock
            </button>
          </div>
        </div>
      )}

      {/* 3. ADD / EDIT PRODUCT MODAL (WITH CUSTOM DEAD STOCK DAYS - POINT 3) */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveProduct}
            className={`w-full max-w-md p-5 rounded-3xl border space-y-4 my-8 ${cardBg}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {editingProduct ? 'Edit Stock Item' : 'Add New Stock Item'}
              </h3>
              <button type="button" onClick={() => setShowProductModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Item Name *</label>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="e.g. Nike Sports Shoes"
                  className={`w-full px-3.5 py-2 rounded-xl border text-sm ${inputBg}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1">Category</label>
                  <input
                    type="text"
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    placeholder="e.g. Footwear"
                    className={`w-full px-3.5 py-2 rounded-xl border text-sm ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1 flex items-center gap-1">
                    <CalendarClock className="w-3.5 h-3.5 text-rose-500" /> Dead Stock Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={prodDeadDays}
                    onChange={(e) => setProdDeadDays(e.target.value)}
                    placeholder="60"
                    className={`w-full px-3.5 py-2 rounded-xl border text-sm ${inputBg}`}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">Sizes / Variants & Rates</span>
                  <button
                    type="button"
                    onClick={() =>
                      setProdVariants([
                        ...prodVariants,
                        { id: uid(), label: '', costPrice: 0, sellPrice: 0, stock: 1, minAlert: 2 }
                      ])
                    }
                    className="text-xs text-indigo-500 font-semibold"
                  >
                    + Add Size
                  </button>
                </div>

                {prodVariants.map((v, idx) => (
                  <div key={v.id} className="grid grid-cols-4 gap-1.5 items-center">
                    <input
                      type="text"
                      value={v.label}
                      onChange={(e) => {
                        const copy = [...prodVariants];
                        copy[idx].label = e.target.value;
                        setProdVariants(copy);
                      }}
                      placeholder="Size/Pack"
                      className={`px-2 py-1.5 rounded-lg border text-xs ${inputBg}`}
                    />
                    <input
                      type="number"
                      value={v.costPrice || ''}
                      onChange={(e) => {
                        const copy = [...prodVariants];
                        copy[idx].costPrice = Number(e.target.value);
                        setProdVariants(copy);
                      }}
                      placeholder="Cost ₹"
                      className={`px-2 py-1.5 rounded-lg border text-xs ${inputBg}`}
                    />
                    <input
                      type="number"
                      value={v.sellPrice || ''}
                      onChange={(e) => {
                        const copy = [...prodVariants];
                        copy[idx].sellPrice = Number(e.target.value);
                        setProdVariants(copy);
                      }}
                      placeholder="Sell ₹"
                      className={`px-2 py-1.5 rounded-lg border text-xs ${inputBg}`}
                    />
                    <input
                      type="number"
                      value={v.stock}
                      onChange={(e) => {
                        const copy = [...prodVariants];
                        copy[idx].stock = Number(e.target.value);
                        setProdVariants(copy);
                      }}
                      placeholder="Qty"
                      className={`px-2 py-1.5 rounded-lg border text-xs ${inputBg}`}
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-indigo-600 text-white font-bold text-sm"
            >
              Save Stock Item
            </button>
          </form>
        </div>
      )}

      {/* 4. CUSTOMER JAMA MODAL */}
      {jamaCustomer && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleCustomerJama} className={`w-full max-w-sm p-5 rounded-3xl border space-y-4 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Paisa Jama: {jamaCustomer.name}</h3>
              <button type="button" onClick={() => setJamaCustomer(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-rose-500 font-semibold">
              Current Baaki: ₹{jamaCustomer.balance}
            </p>
            <input
              type="number"
              required
              autoFocus
              value={jamaAmount}
              onChange={(e) => setJamaAmount(e.target.value)}
              placeholder="Jama Amount ₹"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <input
              type="text"
              value={jamaNote}
              onChange={(e) => setJamaNote(e.target.value)}
              placeholder="Note (e.g. Cash / UPI)"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm"
            >
              Save Jama Entry
            </button>
          </form>
        </div>
      )}

      {/* 5. NEW CUSTOMER UDHAAR MODAL */}
      {showNewUdhaarModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleAddManualUdhaar} className={`w-full max-w-sm p-5 rounded-3xl border space-y-3 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Add Customer Udhaar</h3>
              <button type="button" onClick={() => setShowNewUdhaarModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <input
              type="text"
              required
              value={newCustName}
              onChange={(e) => setNewCustName(e.target.value)}
              placeholder="Customer Name *"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <input
              type="tel"
              value={newCustPhone}
              onChange={(e) => setNewCustPhone(e.target.value)}
              placeholder="Mobile Number"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <input
              type="number"
              required
              value={newCustAmount}
              onChange={(e) => setNewCustAmount(e.target.value)}
              placeholder="Udhaar Amount ₹ *"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm"
            >
              Save Udhaar
            </button>
          </form>
        </div>
      )}

      {/* 6. ADD WHOLESALER BILL MODAL */}
      {showWholesalerModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleAddWholesaler} className={`w-full max-w-sm p-5 rounded-3xl border space-y-3 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Add Wholesaler / Dealer Bill</h3>
              <button type="button" onClick={() => setShowWholesalerModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <input
              type="text"
              required
              value={wsDealer}
              onChange={(e) => setWsDealer(e.target.value)}
              placeholder="Dealer / Agency Name *"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <input
              type="number"
              required
              value={wsBillAmt}
              onChange={(e) => setWsBillAmt(e.target.value)}
              placeholder="Total Bill Amount ₹ *"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <input
              type="number"
              value={wsPaidAmt}
              onChange={(e) => setWsPaidAmt(e.target.value)}
              placeholder="Advance Paid ₹ (Optional)"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <input
              type="text"
              value={wsNote}
              onChange={(e) => setWsNote(e.target.value)}
              placeholder="Bill No. / Note"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm"
            >
              Save Dealer Bill
            </button>
          </form>
        </div>
      )}

      {/* 7. PAY WHOLESALER MODAL (POINT 5) */}
      {payWholesaler && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handlePayWholesalerSubmit} className={`w-full max-w-sm p-5 rounded-3xl border space-y-3 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Pay Dealer: {payWholesaler.dealerName}</h3>
              <button type="button" onClick={() => setPayWholesaler(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-rose-500 font-semibold">
              Pending Baaki: ₹{Math.max(0, payWholesaler.billAmount - payWholesaler.paidAmount)}
            </p>
            <input
              type="number"
              required
              autoFocus
              value={wsPayAmt}
              onChange={(e) => setWsPayAmt(e.target.value)}
              placeholder="Payment Amount ₹ *"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <div className="grid grid-cols-3 gap-2">
              {(['Cash', 'UPI', 'Bank'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setWsPayMode(m)}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    wsPayMode === m ? 'bg-indigo-600 text-white border-indigo-600' : inputBg
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={wsPayNote}
              onChange={(e) => setWsPayNote(e.target.value)}
              placeholder="Note / Reference (Optional)"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm"
            >
              Confirm Payment
            </button>
          </form>
        </div>
      )}

      {/* 8. ADD EXPENSE MODAL */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleAddExpense} className={`w-full max-w-sm p-5 rounded-3xl border space-y-3 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Add Shop Expense</h3>
              <button type="button" onClick={() => setShowExpenseModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <input
              type="text"
              required
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Expense Detail (e.g. Chai, Electricity, Transport)"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <input
              type="number"
              required
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="Amount ₹"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputBg}`}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-rose-600 text-white font-bold text-sm"
            >
              Save Expense
            </button>
          </form>
        </div>
      )}

      {/* 9. BOLKAR HISAAB (AI VOICE) MODAL */}
      {showVoiceModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className={`w-full max-w-md p-5 rounded-3xl border space-y-4 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-500" /> Bolkar Hisaab (AI Assistant)
              </h3>
              <button onClick={() => setShowVoiceModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <button
              onClick={startVoiceRecognition}
              className={`w-full py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 text-white ${
                isListening ? 'bg-rose-600 animate-pulse' : 'bg-indigo-600'
              }`}
            >
              <Mic className="w-5 h-5" />
              {isListening ? 'Sun raha hoon... Boliye' : 'Mic Dabayein & Boliye'}
            </button>

            <div className="flex gap-2">
              <input
                type="text"
                value={voiceText}
                onChange={(e) => setVoiceText(e.target.value)}
                placeholder='e.g. "Rahul ke 300 udhaar likho" ya "Chai 50 kharcha"'
                className={`flex-1 px-3.5 py-2 rounded-xl border text-xs ${inputBg}`}
              />
              <button
                onClick={() => processVoiceCommand(voiceText)}
                disabled={voiceProcessing}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                {voiceProcessing ? '...' : 'Parse'}
              </button>
            </div>

            {voicePreview && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                <div className="text-xs font-bold text-emerald-600 uppercase">
                  Detected: {voicePreview.action}
                </div>
                <div className="text-sm font-semibold">
                  {voicePreview.partyName} — ₹{voicePreview.amount}
                </div>
                <button
                  onClick={confirmVoiceEntry}
                  className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  Confirm & Save Entry
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 10. AI PARCHA SCAN MODAL */}
      {showScanModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className={`w-full max-w-md p-5 rounded-3xl border space-y-4 my-8 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Camera className="w-4 h-4 text-purple-500" /> AI Parcha / Wholesale Bill Scan
              </h3>
              <button onClick={() => setShowScanModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <label className="block w-full py-6 border-2 border-dashed border-purple-400 rounded-2xl text-center cursor-pointer hover:bg-purple-500/5">
              <Camera className="w-7 h-7 mx-auto text-purple-500 mb-1" />
              <span className="text-xs font-bold text-purple-600">
                {scanLoading ? 'AI Bill Padh Raha Hai (5 sec)...' : 'Click / Upload Bill Photo'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleScanBillPhoto}
                className="hidden"
              />
            </label>

            {scannedBillData && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Dealer: {scannedBillData.dealerName}</span>
                  <span>Total: ₹{scannedBillData.totalAmount}</span>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {scannedBillData.items.map((it: any, idx: number) => (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-xl border text-xs ${
                        darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="font-bold">
                        {it.name} ({it.variant}) × {it.qty}
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <span>
                          Cost: ₹{it.costPrice} | Sell: ₹{it.suggestedSellPrice}
                        </span>
                        {it.prevCost !== null && it.prevCost !== it.costPrice && (
                          <span
                            className={`font-bold ${
                              it.costPrice > it.prevCost ? 'text-rose-500' : 'text-emerald-500'
                            }`}
                          >
                            {it.costPrice > it.prevCost
                              ? `↑ Mehenga (Pehle ₹${it.prevCost})`
                              : `↓ Sasta (Pehle ₹${it.prevCost})`}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  onClick={confirmScannedBill}
                  className="w-full py-3 rounded-2xl bg-emerald-600 text-white font-bold text-sm"
                >
                  Confirm & Update Stock + Khata
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
