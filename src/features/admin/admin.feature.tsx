'use client';

/**
 * Root client-only admin dashboard mounted by `app/admin/admin-client.tsx` (`ssr: false`).
 * Coordinates auth, Supabase pull/push sync, failed-write retries, notices, CSV import/export,
 * manual orders, and code-split tabs/modals.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { adminService } from '@/core/services/admin.service';
import {
  productService,
  PRODUCT_SYNC_FAILED_EVENT,
  PRODUCTS_UPDATED_EVENT,
  type ProductSyncFailedDetail,
} from '@/core/services/product.service';
import { productTypeService } from '@/core/services/product-type.service';
import { orderService } from '@/core/services/order.service';
import { deliverySettingsService } from '@/core/services/delivery-settings.service';
import { deliveryFeeFor } from '@/core/utils/delivery.util';
import { storeLinkService } from '@/core/services/store-link.service';
import { customerService } from '@/core/services/customer.service';
import { Product } from '@/core/models/product.model';
import { ProductType } from '@/core/models/product-type.model';
import { CustomerProfile } from '@/core/models/customer.model';
import { CartItem } from '@/core/models/cart.model';
import {
  Order,
  OrderStatus,
  OrderTrackingUpdate,
  PaymentStatus,
  DeliveryZone,
  PaymentMethod,
  OrderSource,
} from '@/core/models/order.model';
import { StoreLink, StoreLinkCategory } from '@/core/models/store-link.model';
import { slugify } from '@/core/utils/slug.util';
import { exportProductsToCsv, mergeProductsFromCsv } from '@/core/utils/csv-products.util';
import { generateOrderNumber } from '@/core/utils/order-number.util';
import { useI18n } from '@/core/i18n/i18n.context';

// Organized Admin Sub-Modules
import { AdminLogin } from './components/admin-login';
import { AdminMetrics } from './components/admin-metrics';
import { AdminShell, type AdminNavGroup } from './components/admin-shell';
import { AdminNotices, type AdminNoticeItem } from './components/admin-notices';
import { AdminColorModeToggle, useAdminColorMode } from './components/admin-color-mode';
import { AdminProductsTab, type StockFilterType, type PriceUpdate } from './tabs/products-tab';
import type { ProductFormState } from './modals/product-modal';
import type { AdminZoomImage } from './modals/image-zoom-modal';
import type { ConfirmChange, ConfirmRequest } from './modals/confirm-action-modal';
import { adminTheme } from './admin.palette';

import {
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Plus,
  Database,
  X,
  Upload,
  Download,
  TrendingUp,
  Sparkles,
  Briefcase,
  ShoppingBag,
  Truck,
  Users,
  Package,
  CircleDollarSign,
  Boxes,
  Tags,
  Link2,
} from 'lucide-react';

/** Placeholder shown while a lazily loaded admin page downloads. */
function AdminPageSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-hidden="true">
      <div className="h-24 rounded-xl border border-slate-200 bg-white" />
      <div className="h-80 rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

// Pages other than Products, and all modals, are code-split: their JavaScript is only
// downloaded when the page is opened or the modal is shown.
const AdminProductTypesTab = dynamic(() => import('./tabs/product-types-tab').then((m) => m.AdminProductTypesTab), { loading: AdminPageSkeleton });
const AdminOrdersTab = dynamic(() => import('./tabs/orders-tab').then((m) => m.AdminOrdersTab), { loading: AdminPageSkeleton });
const AdminDeliveryTab = dynamic(() => import('./tabs/delivery-tab').then((m) => m.AdminDeliveryTab), { loading: AdminPageSkeleton });
const AdminCustomersTab = dynamic(() => import('./tabs/customers-tab').then((m) => m.AdminCustomersTab), { loading: AdminPageSkeleton });
const AdminAnalyticsTab = dynamic(() => import('./tabs/analytics-tab').then((m) => m.AdminAnalyticsTab), { loading: AdminPageSkeleton });
const AdminLinksTab = dynamic(() => import('./tabs/links-tab').then((m) => m.AdminLinksTab), { loading: AdminPageSkeleton });
const AdminHomepageTab = dynamic(() => import('./tabs/homepage-tab').then((m) => m.AdminHomepageTab), { loading: AdminPageSkeleton });
const AdminOperationsTab = dynamic(() => import('./tabs/operations-tab').then((m) => m.AdminOperationsTab), { loading: AdminPageSkeleton });
const AdminProductModal = dynamic(() => import('./modals/product-modal').then((m) => m.AdminProductModal));
const AdminManualOrderModal = dynamic(() => import('./modals/manual-order-modal').then((m) => m.AdminManualOrderModal));
const AdminImageZoomModal = dynamic(() => import('./modals/image-zoom-modal').then((m) => m.AdminImageZoomModal));
const AdminDeleteProductModal = dynamic(() => import('./modals/delete-product-modal').then((m) => m.AdminDeleteProductModal));
const AdminConfirmActionModal = dynamic(() => import('./modals/confirm-action-modal').then((m) => m.AdminConfirmActionModal));

type AdminView =
  | 'orders'
  | 'delivery'
  | 'customers'
  | 'pricing'
  | 'stock'
  | 'types'
  | 'homepage'
  | 'links'
  | 'analytics'
  | 'operations';
type StoreTab = 'pricing' | 'stock' | 'types' | 'analytics' | 'links' | 'homepage';
const STORE_TABS: readonly StoreTab[] = ['pricing', 'stock', 'types', 'analytics', 'links', 'homepage'];
/** Table pages: on large screens only the table scrolls, not the page. */
const FILL_VIEWS: readonly AdminView[] = ['pricing', 'stock', 'orders', 'delivery', 'customers'];

const INITIAL_FORM: ProductFormState = {
  name: '',
  category: 'earrings',
  priceBDT: 172,
  originalPriceBDT: 220,
  costPriceCNY: 66,
  stock: 2,
  imageUrl: '/products/earrings/Wreath%20Flowers.webp',
  images: [],
  description:
    'Exquisite French-style light luxury piece. Hypoallergenic and crafted for effortless everyday elegance.',
  isFeatured: true,
  isNew: true,
};

/** Main `/admin` dashboard container; `initialSection` selects the starting sidebar area (default `'store'` → Stock). */
export function AdminFeature({
  initialSection = 'store',
}: {
  initialSection?: 'store' | 'orders' | 'customers' | 'operations';
} = {}) {
  const { t } = useI18n();
  const colorMode = useAdminColorMode();
  // Authentication State (delegated to AdminService -> AdminRepository)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
    adminService.isAuthenticated()
  );
  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(false);
  const [dbReachable, setDbReachable] = useState<boolean | null>(null);

  // Dashboard State
  const [adminSystem, setAdminSystem] = useState<'store' | 'orders' | 'delivery' | 'customers' | 'operations'>(
    initialSection
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const notifDropdownRef = useRef<HTMLDivElement | null>(null);
  const [zoomedImage, setZoomedImage] = useState<AdminZoomImage | null>(null);
  const [activeTab, setActiveTab] = useState<StoreTab>('stock');
  const [products, setProducts] = useState<Product[]>(() => [...productService.getAllProducts()]);
  const [productTypes, setProductTypes] = useState<ProductType[]>(() => [
    ...productTypeService.getAllProductTypes(),
  ]);
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeDesc, setNewTypeDesc] = useState('');
  const [orders, setOrders] = useState<Order[]>(() => orderService.getOrders());
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [bkashNumber, setBkashNumber] = useState<string>(() => orderService.getBkashNumber());
  const [storeLinks, setStoreLinks] = useState<StoreLink[]>(() => [
    ...storeLinkService.getAllLinks(),
  ]);
  const [newLinkKey, setNewLinkKey] = useState('');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkCategory, setNewLinkCategory] = useState<StoreLinkCategory>('other');

  // Profit & Analytics State
  const [shippingCostPerPiece, setShippingCostPerPiece] = useState<number>(20);
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState<'all' | 'today' | 'week' | 'month'>(
    'all'
  );
  const [analyticsOrderScope, setAnalyticsOrderScope] = useState<'delivered' | 'active'>(
    'delivered'
  );

  // Add / Edit Product Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>(INITIAL_FORM);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  // Every product edit, price, featured, stock and CSV change waits here until the admin confirms
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const cancelConfirm = useCallback(() => setConfirmRequest(null), []);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  // A product change that did not reach the database (stays until it is retried)
  const [syncFailure, setSyncFailure] = useState<ProductSyncFailedDetail | null>(null);
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  // Stock shown when the edit popup opened: stock is only saved if the admin changed it
  const editingOpenStockRef = useRef<number | null>(null);
  // Editing from Pricing locks stock in the popup; editing from Stock locks the prices
  const editLock: 'stock' | 'pricing' | undefined =
    editingId && adminSystem === 'store'
      ? activeTab === 'pricing'
        ? 'stock'
        : activeTab === 'stock'
          ? 'pricing'
          : undefined
      : undefined;
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  // Manual Order (WhatsApp / Facebook Messenger) Modal State
  const [isManualOrderOpen, setIsManualOrderOpen] = useState(false);
  const [manualSource, setManualSource] = useState<OrderSource>('whatsapp');
  const [manualCustName, setManualCustName] = useState('');
  const [manualCustPhone, setManualCustPhone] = useState('');
  const [manualCustAddress, setManualCustAddress] = useState('');
  const [manualDeliveryZone, setManualDeliveryZone] = useState<DeliveryZone>('inside_dhaka');
  const [manualPaymentMethod, setManualPaymentMethod] = useState<PaymentMethod>('cod');
  const [manualTrxId, setManualTrxId] = useState('');
  const [manualSenderPhone, setManualSenderPhone] = useState('');
  const [manualSelectedProductId, setManualSelectedProductId] = useState<string>('');
  const [manualSelectedQty, setManualSelectedQty] = useState<number>(1);
  const [manualItems, setManualItems] = useState<CartItem[]>([]);

  // Catalogue Filter State
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<StockFilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const totalStock = products.reduce((acc, p) => acc + p.stock, 0);
  const soldOutCount = products.filter((p) => p.stock === 0).length;
  const lowStockCount = products.filter((p) => p.stock > 0 && p.stock <= 2).length;
  const isSupabaseConnected = adminService.isDatabaseConfigured();
  const adminEmail = adminService.getDefaultAdminEmail();

  // Profit, Cost & Revenue Calculations (using Hippo tracker Per Piece + Shipping Cost)
  const getUnitBaseCost = (p: Product): number => Number(p.costPriceCNY ?? 0);
  const getUnitLandedCost = (p: Product): number => getUnitBaseCost(p) + shippingCostPerPiece;
  const getUnitMinSellPrice = (p: Product): number => Math.round(getUnitLandedCost(p) * 1.5);
  const getUnitNetProfit = (p: Product): number => p.priceBDT - getUnitLandedCost(p);

  const totalInventoryBaseCost = products.reduce(
    (acc, p) => acc + p.stock * getUnitBaseCost(p),
    0
  );
  const totalInventoryLandedCost = products.reduce(
    (acc, p) => acc + p.stock * getUnitLandedCost(p),
    0
  );
  const totalExpectedRevenue = products.reduce((acc, p) => acc + p.stock * p.priceBDT, 0);
  const totalExpectedNetProfit = totalExpectedRevenue - totalInventoryLandedCost;
  const expectedMarginPercent =
    totalExpectedRevenue > 0
      ? Math.round((totalExpectedNetProfit / totalExpectedRevenue) * 100)
      : 0;

  // Realized Profit from Orders filtered by timeframe (today, week, month, all) and scope
  // Reference time for "overdue" checks; refreshed when notices/analytics are opened.
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const handleChangeTimeframe = (tf: 'all' | 'today' | 'week' | 'month') => {
    setNowMs(Date.now());
    setAnalyticsTimeframe(tf);
  };
  const analyticsFilteredOrders = orders.filter((o) => {
    const matchesScope =
      analyticsOrderScope === 'delivered' ? o.status === 'delivered' : o.status !== 'cancelled';
    if (!matchesScope) return false;
    if (analyticsTimeframe === 'all') return true;
    const orderTimeMs = new Date(o.createdAt).getTime();
    if (Number.isNaN(orderTimeMs)) return true;
    const diffHours = (nowMs - orderTimeMs) / (1000 * 60 * 60);
    if (analyticsTimeframe === 'today') return diffHours <= 24;
    if (analyticsTimeframe === 'week') return diffHours <= 24 * 7;
    if (analyticsTimeframe === 'month') return diffHours <= 24 * 30;
    return true;
  });

  const realizedOrderStats = analyticsFilteredOrders.reduce(
    (acc, order) => {
      for (const item of order.items) {
        const latestProd =
          products.find((p) => p.id === item.product.id || p.slug === item.product.slug) ||
          item.product;
        const unitSell = item.product.priceBDT;
        const unitLanded =
          Number(latestProd.costPriceCNY ?? item.product.costPriceCNY ?? 0) +
          shippingCostPerPiece;
        acc.unitsSold += item.quantity;
        acc.itemRevenue += unitSell * item.quantity;
        acc.itemLandedCost += unitLanded * item.quantity;
        acc.netProfit += (unitSell - unitLanded) * item.quantity;
      }
      return acc;
    },
    { unitsSold: 0, itemRevenue: 0, itemLandedCost: 0, netProfit: 0 }
  );

  const filteredProducts = products.filter((p) => {
    const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;
    const matchesStock =
      stockFilter === 'all'
        ? true
        : stockFilter === 'featured'
        ? Boolean(p.isFeatured)
        : stockFilter === 'in_stock'
        ? p.stock > 0
        : stockFilter === 'low_stock'
        ? p.stock > 0 && p.stock <= 2
        : p.stock === 0;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    return matchesCategory && matchesStock && matchesSearch;
  });

  useEffect(() => {
    void adminService.checkDatabaseConnection().then((ok) => setDbReachable(ok));
  }, []);

  // Show product saves that failed, and retry the ones left over from last time
  useEffect(() => {
    const onFailed = (e: Event) => setSyncFailure((e as CustomEvent<ProductSyncFailedDetail>).detail);
    // Stock saves report the database's stock, which can include other people's orders
    const onProductsUpdated = () => setProducts([...productService.getAllProducts()]);
    window.addEventListener(PRODUCT_SYNC_FAILED_EVENT, onFailed);
    window.addEventListener(PRODUCTS_UPDATED_EVENT, onProductsUpdated);
    const leftover = productService.getPendingWrites();
    if (leftover.length > 0) {
      void productService.retryFailedWrites().then((ok) => {
        if (ok) return;
        const pending = productService.getPendingWrites();
        setSyncFailure({
          productName: pending[0]?.productName ?? leftover[0].productName,
          kind: pending[0]?.kind ?? leftover[0].kind,
          pendingCount: pending.length,
        });
      });
    }
    return () => {
      window.removeEventListener(PRODUCT_SYNC_FAILED_EVENT, onFailed);
      window.removeEventListener(PRODUCTS_UPDATED_EVENT, onProductsUpdated);
    };
  }, []);

  const handleRetrySync = async () => {
    setIsRetryingSync(true);
    const ok = await productService.retryFailedWrites();
    setIsRetryingSync(false);
    refreshProducts();
    if (ok) {
      setSyncFailure(null);
      setSyncMessage('All product changes are saved to the database.');
      setTimeout(() => setSyncMessage(null), 3000);
    } else {
      const pending = productService.getPendingWrites();
      setSyncFailure((prev) => (prev ? { ...prev, pendingCount: pending.length } : prev));
    }
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Compute Important Admin Notices (1. Pending Orders, 2. Hanging Orders > 2 Days, 3. Important Alerts)
  const currentNow = nowMs;
  const twoDaysMs = 2 * 24 * 60 * 60 * 1000;
  const hangingOrders = orders.filter((o) => {
    if (o.status === 'delivered' || o.status === 'cancelled') return false;
    const createdMs = new Date(o.createdAt).getTime();
    return !Number.isNaN(createdMs) && currentNow - createdMs >= twoDaysMs;
  });
  const pendingOrdersList = orders.filter((o) => o.status === 'pending');
  const readyToShipCount = orders.filter((o) => o.status === 'confirmed').length;
  const pendingBkashChecksList = orders.filter(
    (o) => o.paymentMethod === 'bkash' && o.paymentStatus === 'pending' && o.status !== 'cancelled'
  );

  const adminNotices: AdminNoticeItem[] = [
    ...hangingOrders.map((o) => {
      const daysOld = Math.max(2, Math.floor((currentNow - new Date(o.createdAt).getTime()) / (24 * 60 * 60 * 1000)));
      return {
        id: `hanging-${o.id}`,
        category: 'hanging' as const,
        severity: 'critical' as const,
        title: `Order #${o.orderNumber} hanging for ${daysOld} days`,
        description: `${o.customer.fullName} (${o.customer.phone}) • Status: ${o.status.toUpperCase()} • ৳${o.total.toLocaleString()}`,
        badge: `${daysOld}d overdue`,
        onClick: () => {
          setAdminSystem('orders');
          setNotifOpen(false);
        },
      };
    }),
    ...pendingOrdersList.map((o) => ({
      id: `pending-${o.id}`,
      category: 'pending' as const,
      severity: 'warning' as const,
      title: `Pending Order #${o.orderNumber} awaiting confirmation`,
      description: `${o.customer.fullName} (${o.customer.phone}) • ${o.items.reduce((s, i) => s + i.quantity, 0)} item(s) • ৳${o.total.toLocaleString()}`,
      badge: 'Pending Order',
      onClick: () => {
        setAdminSystem('orders');
        setNotifOpen(false);
      },
    })),
    ...pendingBkashChecksList.map((o) => ({
      id: `bkash-${o.id}`,
      category: 'alert' as const,
      severity: 'critical' as const,
      title: `bKash TrxID verification needed (#${o.orderNumber})`,
      description: `TrxID: ${o.trxId || 'Not provided'} • Sender: ${o.bkashSenderNumber || o.customer.phone} • ৳${o.total.toLocaleString()}`,
      badge: 'bKash Check',
      onClick: () => {
        setAdminSystem('orders');
        setNotifOpen(false);
      },
    })),
    ...(soldOutCount > 0
      ? [
          {
            id: 'alert-sold-out',
            category: 'alert' as const,
            severity: 'critical' as const,
            title: `${soldOutCount} product(s) are completely Sold Out`,
            description: 'Restock sold-out pieces or mark them restocked in Store Management.',
            badge: 'Inventory Alert',
            onClick: () => {
              setAdminSystem('store');
              setActiveTab('stock');
              setStockFilter('sold_out');
              setNotifOpen(false);
            },
          },
        ]
      : []),
    ...(lowStockCount > 0
      ? [
          {
            id: 'alert-low-stock',
            category: 'alert' as const,
            severity: 'warning' as const,
            title: `${lowStockCount} product(s) running low on stock (≤2 left)`,
            description: 'Review low-stock items to prevent stockouts on high-demand pieces.',
            badge: 'Low Stock',
            onClick: () => {
              setAdminSystem('store');
              setActiveTab('stock');
              setStockFilter('low_stock');
              setNotifOpen(false);
            },
          },
        ]
      : []),
    ...(!isSupabaseConnected || !dbReachable
      ? [
          {
            id: 'alert-db-connection',
            category: 'alert' as const,
            severity: 'info' as const,
            title: 'Store running in local fallback mode',
            description: 'Verify cloud connection to sync live changes.',
            badge: 'System Notice',
            onClick: () => {
              setNotifOpen(false);
            },
          },
        ]
      : []),
  ];

  const criticalAlertCount =
    hangingOrders.length + pendingOrdersList.length + pendingBkashChecksList.length + (soldOutCount > 0 ? 1 : 0);

  // The httpOnly session cookie decides who is signed in; the browser flag only draws the first frame.
  useEffect(() => {
    let cancelled = false;
    void adminService.verifySession().then((ok) => {
      if (!cancelled) setIsAuthenticated(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    void adminService.syncAllFromDatabase().then((synced) => {
      setProductTypes([...synced.productTypes]);
      setProducts([...synced.products]);
      setOrders([...synced.orders]);
      setStoreLinks([...synced.storeLinks]);
    });
    void customerService.getAllCustomers().then((custs) => {
      setCustomers(custs);
    });
  }, [isAuthenticated]);

  // ---------- Auth & Order Handlers ----------
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCheckingAuth(true);
    setLoginError(null);

    const result = await adminService.loginWithResult(loginId, loginPass);
    setIsCheckingAuth(false);

    if (result === 'ok') {
      setIsAuthenticated(true);
      setLoginError(null);
      setOrders(orderService.getOrders());
      setProducts([...productService.getAllProducts()]);
    } else {
      setLoginError(result === 'unavailable' ? t.admin.login.serverUnavailable : t.admin.login.invalidCredentials);
    }
  };

  const handleLogout = () => {
    adminService.logout();
    setIsAuthenticated(false);
    setLoginId('');
    setLoginPass('');
  };

  const refreshProducts = () => {
    setProducts([...productService.getAllProducts()]);
  };

  const handleStatusChange = (orderId: string, status: OrderStatus) => {
    const existingOrder = orderService.getOrderById(orderId);
    const previousStatus = existingOrder?.status;

    orderService.updateOrderStatus(orderId, status);
    setOrders(orderService.getOrders());

    // Automatically restore stock if an active order is cancelled, or re-deduct if un-cancelled
    if (existingOrder && previousStatus && previousStatus !== status) {
      if (status === 'cancelled' && previousStatus !== 'cancelled') {
        existingOrder.items.forEach((item) => {
          productService.updateProductStock(item.product.id, item.quantity);
        });
        refreshProducts();
        setSyncMessage(
          `Order ${existingOrder.orderNumber} cancelled — restored stock for ${existingOrder.items.length} item(s).`
        );
        setTimeout(() => setSyncMessage(null), 4000);
      } else if (previousStatus === 'cancelled') {
        existingOrder.items.forEach((item) => {
          productService.updateProductStock(item.product.id, -item.quantity);
        });
        refreshProducts();
        setSyncMessage(
          `Order ${existingOrder.orderNumber} reactivated — deducted stock for ${existingOrder.items.length} item(s).`
        );
        setTimeout(() => setSyncMessage(null), 4000);
      }
    }
  };

  const handlePaymentStatusChange = (orderId: string, paymentStatus: PaymentStatus) => {
    orderService.updatePaymentStatus(orderId, paymentStatus);
    setOrders(orderService.getOrders());
  };

  const handleUpdateOrderTracking = (orderId: string, tracking: OrderTrackingUpdate) => {
    orderService.updateOrderTracking(orderId, tracking);
    setOrders([...orderService.getOrders()]);
    setSyncMessage(
      `Assigned tracking ${tracking.trackingNumber} (${tracking.courierName || 'Courier'}) to order`
    );
    setTimeout(() => setSyncMessage(null), 3500);
  };

  const handleSaveBkashNumber = (e: React.FormEvent) => {
    e.preventDefault();
    orderService.setBkashNumber(bkashNumber);
    setSyncMessage(`Store bKash number updated to ${bkashNumber}!`);
    setTimeout(() => setSyncMessage(null), 3000);
  };

  // ---------- Confirmation popup helpers ----------
  const tm = t.admin.modals;
  const money = (n?: number | null) => (n === undefined || n === null ? '—' : `৳${n.toLocaleString()}`);
  const yesNo = (b?: boolean) => (b ? tm.valueYes : tm.valueNo);

  /** Shows the popup; `action` runs only after the admin confirms. */
  const askConfirm = (req: Omit<ConfirmRequest, 'onConfirm'>, action: () => void) =>
    setConfirmRequest({
      ...req,
      onConfirm: () => {
        setConfirmRequest(null);
        action();
      },
    });

  const confirmStock = (product: Product, nextStock: number, action: () => void) =>
    askConfirm(
      {
        title: tm.confirmStockTitle,
        product,
        changes: [{ label: tm.fieldStock, from: product.stock, to: nextStock }],
      },
      action
    );

  const handleStockDelta = (productId: string, delta: number) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    confirmStock(product, Math.max(0, product.stock + delta), () => {
      productService.updateProductStock(productId, delta);
      refreshProducts();
    });
  };

  const handleMarkOneSold = (product: Product) => {
    if (product.stock <= 0) return;
    const nextStock = Math.max(0, product.stock - 1);
    confirmStock(product, nextStock, () => {
      productService.updateProductStock(product.id, -1);
      refreshProducts();
      setSyncMessage(
        nextStock === 0
          ? `Sold 1 × "${product.name}" — item is now SOLD OUT (0 left).`
          : `Sold 1 × "${product.name}" — ${nextStock} unit(s) remaining in stock.`
      );
      setTimeout(() => setSyncMessage(null), 3500);
    });
  };

  const handleMarkSoldOut = (product: Product) => {
    confirmStock(product, 0, () => {
      productService.setProductStock(product.id, 0);
      refreshProducts();
      setSyncMessage(`Marked "${product.name}" as SOLD OUT (stock set to 0).`);
      setTimeout(() => setSyncMessage(null), 3500);
    });
  };

  const handleQuickRestock = (product: Product, addQty: number) => {
    confirmStock(product, product.stock + addQty, () => {
      productService.updateProductStock(product.id, addQty);
      refreshProducts();
      setSyncMessage(`Restocked "${product.name}" (+${addQty} units).`);
      setTimeout(() => setSyncMessage(null), 3500);
    });
  };

  const openManualOrderModal = () => {
    const firstAvailable = products.find((p) => p.stock > 0);
    setManualSource('whatsapp');
    setManualCustName('');
    setManualCustPhone('');
    setManualCustAddress('');
    setManualDeliveryZone('inside_dhaka');
    setManualPaymentMethod('cod');
    setManualTrxId('');
    setManualSenderPhone('');
    setManualSelectedProductId(firstAvailable ? firstAvailable.id : '');
    setManualSelectedQty(1);
    setManualItems([]);
    setIsManualOrderOpen(true);
  };

  const handleAddManualItem = () => {
    if (!manualSelectedProductId) return;
    const prod = products.find((p) => p.id === manualSelectedProductId);
    if (!prod || prod.stock <= 0) return;

    setManualItems((prev) => {
      const existing = prev.find((i) => i.product.id === prod.id);
      const currentQty = existing ? existing.quantity : 0;
      const nextQty = Math.min(prod.stock, currentQty + Math.max(1, manualSelectedQty));
      if (existing) {
        return prev.map((i) => (i.product.id === prod.id ? { ...i, quantity: nextQty } : i));
      }
      return [
        ...prev,
        { product: prod, quantity: Math.min(prod.stock, Math.max(1, manualSelectedQty)) },
      ];
    });
    setManualSelectedQty(1);
  };

  const handleRemoveManualItem = (productId: string) => {
    setManualItems((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const handleSubmitManualOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = manualCustName.trim().slice(0, 30);
    const cleanPhone = manualCustPhone.trim().slice(0, 14);
    const cleanAddress = manualCustAddress.trim().slice(0, 250);

    if (!cleanName || cleanName.length < 2) {
      alert('Please enter a valid customer full name (at least 2 characters, max 30).');
      return;
    }
    if (!cleanPhone || !/^(?:\+?8801|01)[3-9]\d{8}$/.test(cleanPhone)) {
      alert('Please enter a valid 11-digit Bangladeshi mobile number (e.g. 017XXXXXXXX).');
      return;
    }
    if (!cleanAddress || cleanAddress.length < 5) {
      alert('Please enter a complete delivery address (at least 5 characters, max 250).');
      return;
    }
    if (manualItems.length === 0) {
      alert('Please add at least 1 jewellery piece to the manual order.');
      return;
    }

    const subtotal = manualItems.reduce(
      (sum, item) => sum + item.product.priceBDT * item.quantity,
      0
    );
    const delivery = deliverySettingsService.get();
    const deliveryFee = deliveryFeeFor(delivery, manualDeliveryZone, subtotal);
    const codFee = manualPaymentMethod === 'cod' ? delivery.codFee : 0;
    const total = subtotal + deliveryFee + codFee;
    const orderNumber = generateOrderNumber();

    const newOrder: Order = {
      id: `order-${Date.now()}`,
      orderNumber,
      createdAt: new Date().toISOString(),
      customer: {
        fullName: cleanName,
        phone: cleanPhone,
        address: cleanAddress,
        deliveryZone: manualDeliveryZone,
        orderSource: manualSource,
        notes: `Manual ${manualSource === 'whatsapp' ? 'WhatsApp' : 'Facebook Messenger'} Order`,
      },
      customerPhone: cleanPhone,
      items: manualItems,
      subtotal,
      deliveryFee,
      total,
      paymentMethod: manualPaymentMethod,
      status: 'confirmed',
      paymentStatus:
        manualPaymentMethod === 'bkash' && manualTrxId.trim() ? 'verified' : 'pending',
      trxId: manualTrxId.trim() ? manualTrxId.trim().toUpperCase().slice(0, 15) : undefined,
      bkashSenderNumber: manualSenderPhone.trim() ? manualSenderPhone.trim().slice(0, 14) : undefined,
      estimatedDelivery: delivery.zones[manualDeliveryZone].days,
    };

    manualItems.forEach((item) => {
      productService.updateProductStock(item.product.id, -item.quantity);
    });

    orderService.saveOrder(newOrder);

    refreshProducts();
    setOrders(orderService.getOrders());
    setIsManualOrderOpen(false);
    setAdminSystem('orders');
    setSyncMessage(
      `Created ${manualSource.toUpperCase()} Order ${orderNumber} for ${manualCustName.trim()} (${manualCustPhone.trim()})! Stock automatically deducted and customer can track on /account.`
    );
    setTimeout(() => setSyncMessage(null), 5000);
  };

  // ---------- Product, CSV & Store Link Handlers ----------
  const openAddModal = () => {
    setEditingId(null);
    setForm({
      ...INITIAL_FORM,
      category: productTypes[0]?.slug || 'earrings',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingId(product.id);
    editingOpenStockRef.current = product.stock;
    const existingImages =
      Array.isArray(product.images) && product.images.length > 0
        ? product.images
        : [product.imageUrl];
    setForm({
      id: product.id,
      name: product.name,
      category: product.category,
      priceBDT: product.priceBDT,
      originalPriceBDT: product.originalPriceBDT || product.priceBDT,
      costPriceCNY: product.costPriceCNY ?? 50,
      stock: product.stock,
      imageUrl: product.imageUrl,
      images: existingImages,
      description: product.description,
      isFeatured: Boolean(product.isFeatured),
      isNew: Boolean(product.isNew),
    });
    setIsModalOpen(true);
  };

  const handleDeleteProduct = (product: Product) => {
    setProductToDelete(product);
  };

  const handleConfirmDeleteProduct = (product: Product) => {
    productService.deleteProduct(product.id);
    refreshProducts();
    setSyncMessage(`Deleted "${product.name}" from catalogue.`);
    setTimeout(() => setSyncMessage(null), 3000);
    setProductToDelete(null);
  };

  /** Pricing page: save only the price fields that changed. Stock is never sent. */
  const handleSavePrices = (updates: PriceUpdate[], onSaved?: () => void) => {
    const changes: ConfirmChange[] = [];
    let single: Product | undefined;
    for (const update of updates) {
      const existing = productService.getProductById(update.id);
      if (!existing) continue;
      single = updates.length === 1 ? existing : undefined;
      const prefix = updates.length === 1 ? '' : `${existing.name} · `;
      if (update.priceBDT !== undefined && update.priceBDT !== existing.priceBDT)
        changes.push({ label: `${prefix}${tm.fieldPrice}`, from: money(existing.priceBDT), to: money(update.priceBDT) });
      if (update.originalPriceBDT !== undefined && update.originalPriceBDT !== (existing.originalPriceBDT ?? null))
        changes.push({ label: `${prefix}${tm.fieldOriginalPrice}`, from: money(existing.originalPriceBDT), to: money(update.originalPriceBDT) });
      if (update.costPriceCNY !== undefined && update.costPriceCNY !== existing.costPriceCNY)
        changes.push({ label: `${prefix}${tm.fieldCost}`, from: money(existing.costPriceCNY), to: money(update.costPriceCNY) });
    }
    askConfirm({ title: tm.confirmPricesTitle, product: single, changes }, () => {
      applySavePrices(updates);
      onSaved?.();
    });
  };

  const applySavePrices = (updates: PriceUpdate[]) => {
    let saved = 0;
    let lastName = '';
    for (const update of updates) {
      const existing = productService.getProductById(update.id);
      if (!existing) continue;
      const next: Product = { ...existing };
      if (update.priceBDT !== undefined) next.priceBDT = update.priceBDT;
      if (update.costPriceCNY !== undefined) next.costPriceCNY = update.costPriceCNY;
      if (update.originalPriceBDT !== undefined) next.originalPriceBDT = update.originalPriceBDT ?? undefined;
      productService.updateProduct(next);
      saved += 1;
      lastName = existing.name;
    }
    refreshProducts();
    setSyncMessage(saved === 1 ? `Saved new price for "${lastName}".` : `Saved new prices for ${saved} products.`);
    setTimeout(() => setSyncMessage(null), 3000);
  };

  const handleToggleFeatured = (product: Product) => {
    askConfirm(
      {
        title: tm.confirmFeaturedTitle,
        product,
        changes: [{ label: tm.fieldFeatured, from: yesNo(product.isFeatured), to: yesNo(!product.isFeatured) }],
      },
      () => {
        productService.toggleProductFeatured(product.id);
        refreshProducts();
        setSyncMessage(
          product.isFeatured
            ? `Removed "${product.name}" from featured pieces`
            : `Marked "${product.name}" as Featured ★`
        );
        setTimeout(() => setSyncMessage(null), 3000);
      }
    );
  };

  const handleAddProductType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTypeName.trim()) return;
    const created = productTypeService.addProductType(newTypeName.trim(), newTypeDesc.trim());
    setProductTypes([...productTypeService.getAllProductTypes()]);
    setNewTypeName('');
    setNewTypeDesc('');
    setSyncMessage(
      `Product type "${created.name}" (${created.slug}) added to public.product_types! You can now add products of this type.`
    );
    setTimeout(() => setSyncMessage(null), 4000);
  };

  const handleDeleteProductType = (typeItem: ProductType) => {
    const usedCount = products.filter((p) => p.category === typeItem.slug).length;
    if (usedCount > 0) {
      alert(
        `Cannot remove product type "${typeItem.name}" because ${usedCount} product(s) currently belong to this type.`
      );
      return;
    }
    if (!confirm(`Remove product type "${typeItem.name}" (${typeItem.slug})?`)) return;
    productTypeService.deleteProductType(typeItem.slug);
    setProductTypes([...productTypeService.getAllProductTypes()]);
    if (selectedCategory === typeItem.slug) {
      setSelectedCategory('all');
    }
    setSyncMessage(`Removed product type "${typeItem.name}".`);
    setTimeout(() => setSyncMessage(null), 3000);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedType = productTypeService.getProductTypeBySlug(form.category);
    if (!matchedType) {
      alert(
        `Product type "${form.category}" does not exist yet! Please add it in the Product Types table first.`
      );
      return;
    }

    const finalImages = Array.from(
      new Set(
        [form.imageUrl, ...(form.images || [])].filter((url): url is string =>
          Boolean(url && url.trim())
        )
      )
    );

    const finish = (message: string) => {
      refreshProducts();
      setIsModalOpen(false);
      setSyncMessage(message);
      setTimeout(() => setSyncMessage(null), 3000);
    };

    if (editingId) {
      const existing = productService.getProductById(editingId);
      if (existing) {
        // Fields locked in this popup keep their saved values, whatever the form holds
        const keepPrices = editLock === 'pricing';
        const next: Product = {
          ...existing,
          name: form.name,
          category: matchedType.slug,
          categoryName: matchedType.name,
          priceBDT: keepPrices ? existing.priceBDT : Number(form.priceBDT),
          originalPriceBDT: keepPrices ? existing.originalPriceBDT : Number(form.originalPriceBDT),
          costPriceCNY: keepPrices ? existing.costPriceCNY : Number(form.costPriceCNY),
          // Keep the current stock unless the admin typed a new number (never from
          // Pricing), so orders placed while the popup was open are not undone
          stock:
            editLock !== 'stock' && Number(form.stock) !== editingOpenStockRef.current
              ? Number(form.stock)
              : existing.stock,
          imageUrl: form.imageUrl,
          images: finalImages,
          description: form.description,
          isFeatured: form.isFeatured,
          isNew: form.isNew,
        };
        const changes: ConfirmChange[] = [];
        const add = (label: string, from: string | number, to: string | number) => {
          if (from !== to) changes.push({ label, from, to });
        };
        add(tm.fieldName, existing.name, next.name);
        add(tm.fieldType, existing.categoryName, next.categoryName);
        add(tm.fieldPrice, money(existing.priceBDT), money(next.priceBDT));
        add(tm.fieldOriginalPrice, money(existing.originalPriceBDT), money(next.originalPriceBDT));
        add(tm.fieldCost, money(existing.costPriceCNY), money(next.costPriceCNY));
        add(tm.fieldStock, existing.stock, next.stock);
        const oldImages = existing.images?.length ? existing.images : [existing.imageUrl];
        if (existing.imageUrl !== next.imageUrl || JSON.stringify(oldImages) !== JSON.stringify(next.images)) {
          changes.push({ label: tm.fieldImages, from: oldImages.length, to: `${next.images?.length ?? 0} (${tm.valueChanged})` });
        }
        if (existing.description !== next.description) {
          changes.push({ label: tm.fieldDescription, to: tm.valueChanged });
        }
        add(tm.fieldFeatured, yesNo(existing.isFeatured), yesNo(next.isFeatured));
        add(tm.fieldNewArrival, yesNo(existing.isNew), yesNo(next.isNew));
        if (changes.length === 0) {
          finish('No changes to save.');
          return;
        }
        askConfirm({ title: tm.confirmEditTitle, product: existing, changes }, () => {
          productService.updateProduct(next);
          finish('Product updated successfully!');
        });
      }
    } else {
      const slug = `${matchedType.slug}-${slugify(form.name)}-${Date.now()
        .toString()
        .slice(-4)}`;
      const newProd: Product = {
        id: `prod-${Date.now()}`,
        name: form.name,
        slug,
        category: matchedType.slug,
        categoryName: matchedType.name,
        priceBDT: Number(form.priceBDT),
        originalPriceBDT: Number(form.originalPriceBDT),
        costPriceCNY: Number(form.costPriceCNY),
        stock: Number(form.stock),
        imageUrl: form.imageUrl,
        images: finalImages,
        description: form.description,
        isFeatured: form.isFeatured,
        isNew: form.isNew,
        tags:
          matchedType.slug === 'earrings'
            ? ['Hypoallergenic', 'Ear Clip']
            : [matchedType.name, 'Light Luxury'],
      };
      askConfirm(
        {
          title: tm.confirmAddTitle,
          product: newProd,
          changes: [
            { label: tm.fieldName, to: newProd.name },
            { label: tm.fieldType, to: newProd.categoryName },
            { label: tm.fieldPrice, to: money(newProd.priceBDT) },
            { label: tm.fieldCost, to: money(newProd.costPriceCNY) },
            { label: tm.fieldStock, to: newProd.stock },
            { label: tm.fieldImages, to: finalImages.length },
            { label: tm.fieldFeatured, to: yesNo(newProd.isFeatured) },
            { label: tm.fieldNewArrival, to: yesNo(newProd.isNew) },
          ],
        },
        () => {
          productService.addProduct(newProd);
          finish('New product added to catalogue!');
        }
      );
    }
  };

  const handleExportCsv = (onlyFiltered = false) => {
    const targetList = onlyFiltered ? filteredProducts : products;
    const csvContent = exportProductsToCsv(targetList);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const suffix =
      onlyFiltered && selectedCategory !== 'all' ? selectedCategory : 'all_products';
    link.href = url;
    link.setAttribute(
      'download',
      `melo_${suffix}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setSyncMessage(
      `Exported ${targetList.length} product(s) to CSV! You can edit prices or stock and import it back.`
    );
    setTimeout(() => setSyncMessage(null), 4000);
  };

  const handleImportCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const csvText = await file.text();
      const defaultCat = selectedCategory !== 'all' ? selectedCategory : 'earrings';
      const diff = mergeProductsFromCsv(
        csvText,
        productService.getAllProducts(),
        productTypeService.getAllProductTypes(),
        defaultCat,
        file.name
      );

      const skippedNotice =
        diff.skippedTypes.length > 0
          ? ` (Skipped unknown product type(s): ${diff.skippedTypes.join(
              ', '
            )} — add them in Product Types tab first!)`
          : '';

      const apply = async () => {
        await productService.applyImportedProductsDiff(diff.mergedProducts, diff.changedProducts);
        refreshProducts();
        setSyncMessage(
          `CSV Import Complete ("${file.name}"): ${diff.updatedCount} updated, ${diff.addedCount} new added, ${diff.unchangedCount} unchanged (kept as-is).${skippedNotice}`
        );
        setTimeout(() => setSyncMessage(null), 6000);
      };

      if (diff.changedProducts.length === 0) {
        setSyncMessage(`Nothing to import from "${file.name}": every product is unchanged.${skippedNotice}`);
        setTimeout(() => setSyncMessage(null), 5000);
        return;
      }

      const changes: ConfirmChange[] = [
        { label: tm.importUpdated, to: diff.updatedCount },
        { label: tm.importAdded, to: diff.addedCount },
        { label: tm.importUnchanged, to: diff.unchangedCount },
      ];
      if (diff.skippedTypes.length > 0) {
        changes.push({ label: tm.importSkippedTypes, to: diff.skippedTypes.join(', ') });
      }
      for (const changed of diff.changedProducts) {
        const before = productService.getProductById(changed.id);
        if (!before) {
          changes.push({ label: changed.name, to: `${money(changed.priceBDT)} · ${tm.fieldStock} ${changed.stock}` });
          continue;
        }
        if (before.priceBDT !== changed.priceBDT)
          changes.push({ label: `${changed.name} · ${tm.fieldPrice}`, from: money(before.priceBDT), to: money(changed.priceBDT) });
        if (before.stock !== changed.stock)
          changes.push({ label: `${changed.name} · ${tm.fieldStock}`, from: before.stock, to: changed.stock });
      }
      askConfirm({ title: tm.confirmImportTitle, subject: file.name, changes }, () => void apply());
    } catch {
      setSyncMessage('Could not parse CSV file. Please check the file format.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      if (csvFileInputRef.current) {
        csvFileInputRef.current.value = '';
      }
    }
  };

  const handlePushToDatabase = async () => {
    if (!isSupabaseConnected) {
      setSyncMessage(
        'Saved in browser storage! Add NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local to sync with cloud DB.'
      );
      setTimeout(() => setSyncMessage(null), 5000);
      return;
    }
    setSyncMessage('Syncing product types, products, and store URLs to Supabase PostgreSQL...');
    const okProducts = await adminService.pushAllToDatabase();
    refreshProducts();
    if (okProducts && productService.getPendingWrites().length === 0) setSyncFailure(null);
    setSyncMessage(
      okProducts
        ? 'All product types, products, and store URLs synced to Supabase database successfully!'
        : 'Could not sync — run supabase/sql/01_schema.sql (and supabase/sql/legacy/product_types.sql on older DBs) in Supabase first.'
    );
    setTimeout(() => setSyncMessage(null), 4000);
  };

  const handleUpdateStoreLink = (link: StoreLink) => {
    storeLinkService.upsertLink(link);
    setStoreLinks([...storeLinkService.getAllLinks()]);
    setSyncMessage(`Updated "${link.label}" URL!`);
    setTimeout(() => setSyncMessage(null), 3000);
  };

  const handleAddNewStoreLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLinkLabel.trim() || !newLinkUrl.trim()) return;
    const key = newLinkKey.trim() || slugify(newLinkLabel).replace(/-/g, '_');
    storeLinkService.upsertLink({
      key,
      label: newLinkLabel.trim(),
      url: newLinkUrl.trim(),
      category: newLinkCategory,
      isActive: true,
    });
    setStoreLinks([...storeLinkService.getAllLinks()]);
    setNewLinkKey('');
    setNewLinkLabel('');
    setNewLinkUrl('');
    setNewLinkCategory('other');
    setSyncMessage(`Added "${newLinkLabel.trim()}" to Store Links!`);
    setTimeout(() => setSyncMessage(null), 3000);
  };

  const handleDeleteStoreLink = (link: StoreLink) => {
    if (!confirm(`Remove "${link.label}" (${link.key}) URL?`)) return;
    storeLinkService.deleteLink(link.key);
    setStoreLinks([...storeLinkService.getAllLinks()]);
    setSyncMessage(`Removed "${link.label}" URL.`);
    setTimeout(() => setSyncMessage(null), 3000);
  };

  // Protected Login Gate when not authenticated
  if (!isAuthenticated) {
    return (
      <AdminLogin
        loginId={loginId}
        onChangeLoginId={setLoginId}
        loginPass={loginPass}
        onChangeLoginPass={setLoginPass}
        loginError={loginError}
        isCheckingAuth={isCheckingAuth}
        onSubmitLogin={handleLogin}
      />
    );
  }

  // ---------- Navigation ----------
  const currentView: AdminView = adminSystem === 'store'
    ? (STORE_TABS as readonly string[]).includes(activeTab) ? activeTab : 'stock'
    : adminSystem;

  const navigateTo = (view: AdminView) => {
    if ((STORE_TABS as readonly string[]).includes(view)) {
      setAdminSystem('store');
      setActiveTab(view as StoreTab);
    } else {
      setAdminSystem(view as 'orders' | 'delivery' | 'customers' | 'operations');
    }
    if (view === 'analytics') setNowMs(Date.now());
    setNotifOpen(false);
    window.scrollTo({ top: 0 });
  };

  const navGroups: AdminNavGroup<AdminView>[] = [
    {
      label: t.admin.nav.sales,
      items: [
        { key: 'orders', label: t.admin.subTabs.orders, icon: ShoppingBag, tone: 'emerald', badge: pendingOrdersList.length, badgeTone: 'alert' },
        { key: 'delivery', label: t.admin.subTabs.delivery, icon: Truck, tone: 'sky', badge: readyToShipCount },
        { key: 'customers', label: t.admin.nav.customers, icon: Users, tone: 'sky', badge: customers.length },
      ],
    },
    {
      label: t.admin.nav.catalogue,
      items: [
        {
          id: 'products',
          label: t.admin.subTabs.products,
          icon: Package,
          tone: 'violet',
          badge: products.length,
          children: [
            { key: 'pricing', label: t.admin.subTabs.pricing, icon: CircleDollarSign, tone: 'violet' },
            { key: 'stock', label: t.admin.subTabs.stock, icon: Boxes, tone: 'violet' },
          ],
        },
        { key: 'types', label: t.admin.subTabs.productTypes, icon: Tags, tone: 'fuchsia', badge: productTypes.length },
      ],
    },
    {
      label: t.admin.nav.storefront,
      items: [
        { key: 'homepage', label: t.admin.subTabs.homepage, icon: Sparkles, tone: 'amber' },
        { key: 'links', label: t.admin.subTabs.links, icon: Link2, tone: 'teal', badge: storeLinks.length },
      ],
    },
    {
      label: t.admin.nav.insights,
      items: [{ key: 'analytics', label: t.admin.subTabs.analytics, icon: TrendingUp, tone: 'indigo' }],
    },
    {
      label: t.admin.nav.business,
      items: [{ key: 'operations', label: t.admin.nav.operations, icon: Briefcase, tone: 'orange' }],
    },
  ];

  const pageTitles: Record<AdminView, string> = {
    orders: t.admin.subTabs.orders,
    delivery: t.admin.subTabs.delivery,
    customers: t.admin.nav.customers,
    pricing: `${t.admin.subTabs.products} · ${t.admin.subTabs.pricing}`,
    stock: `${t.admin.subTabs.products} · ${t.admin.subTabs.stock}`,
    types: t.admin.subTabs.productTypes,
    homepage: t.admin.subTabs.homepage,
    links: t.admin.subTabs.links,
    analytics: t.admin.subTabs.analytics,
    operations: t.admin.nav.operations,
  };

  const btn = adminTheme.button;
  const isProductsView = currentView === 'pricing' || currentView === 'stock';

  const topBarActions = (
    <>
      {isProductsView && (
        <>
          <button
            type="button"
            onClick={() => csvFileInputRef.current?.click()}
            className={`${btn.secondary} max-md:hidden`}
            title={t.admin.productsTab.importCsvDiff}
            aria-label={t.admin.header.importCsv}
          >
            <Upload className="h-4 w-4" />
            <span className="hidden 2xl:inline">{t.admin.header.importCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv(false)}
            className={`${btn.secondary} max-md:hidden`}
            title={t.admin.header.exportCsv}
            aria-label={t.admin.header.exportCsv}
          >
            <Download className="h-4 w-4" />
            <span className="hidden 2xl:inline">{t.admin.header.exportCsv}</span>
          </button>
          <button type="button" onClick={openAddModal} className={btn.primary}>
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">{t.admin.header.addNewPiece}</span>
          </button>
        </>
      )}
      {(currentView === 'orders' || currentView === 'customers') && (
        <button
          type="button"
          onClick={openManualOrderModal}
          className={btn.success}
          title="Create an order from WhatsApp or Facebook Messenger and automatically deduct stock"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">{t.admin.header.manualOrder}</span>
        </button>
      )}
      <button
        type="button"
        onClick={handlePushToDatabase}
        className={`${btn.secondary} px-2.5 sm:px-3.5`}
        title="Push the local catalogue, product types and links to Supabase"
        aria-label={t.admin.header.syncToDb}
      >
        <Database className="h-4 w-4 text-slate-500" />
        <span className="hidden xl:inline">{t.admin.header.syncToDb}</span>
      </button>
      <AdminColorModeToggle
        mode={colorMode.mode}
        onToggle={colorMode.toggle}
        labels={{ darkMode: t.admin.header.darkMode, lightMode: t.admin.header.lightMode }}
      />
      <AdminNotices
        notices={adminNotices}
        pendingCount={pendingOrdersList.length}
        overdueCount={hangingOrders.length}
        alertCount={pendingBkashChecksList.length + (soldOutCount > 0 ? 1 : 0) + (lowStockCount > 0 ? 1 : 0)}
        hasCritical={criticalAlertCount > 0}
        isOpen={notifOpen}
        onToggle={() => {
          setNowMs(Date.now());
          setNotifOpen((prev) => !prev);
        }}
        onClose={() => setNotifOpen(false)}
        containerRef={notifDropdownRef}
        label={t.admin.nav.notices}
      />
    </>
  );

  return (
    <>
      <input
        ref={csvFileInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleImportCsvFile}
        className="hidden"
      />

      <AdminShell
        groups={navGroups}
        activeKey={currentView}
        onNavigate={navigateTo}
        title={pageTitles[currentView]}
        description={t.admin.pages[currentView]}
        actions={topBarActions}
        fill={FILL_VIEWS.includes(currentView)}
        adminEmail={adminEmail}
        onSignOut={handleLogout}
        labels={{
          signedInAs: t.admin.header.signedInAs,
          viewStorefront: t.admin.nav.viewStorefront,
          signOut: t.admin.header.signOut,
          openMenu: t.admin.nav.openMenu,
          closeMenu: t.admin.nav.closeMenu,
        }}
      >
        {currentView === 'operations' && <AdminOperationsTab />}

        {currentView === 'orders' && (
          <AdminOrdersTab
            orders={orders}
            customers={customers}
            bkashNumber={bkashNumber}
            onChangeBkashNumber={setBkashNumber}
            onSaveBkashNumber={handleSaveBkashNumber}
            onRefreshOrders={() => {
              void orderService.syncFromDatabase().then((o) => setOrders([...o]));
              void customerService.getAllCustomers().then((c) => setCustomers(c));
            }}
            onPaymentStatusChange={handlePaymentStatusChange}
            onOrderStatusChange={handleStatusChange}
            onUpdateOrderTracking={handleUpdateOrderTracking}
            onZoomImage={setZoomedImage}
          />
        )}

        {currentView === 'delivery' && (
          <AdminDeliveryTab
            orders={orders}
            onRefreshOrders={() => {
              void orderService.syncFromDatabase().then((o) => setOrders([...o]));
            }}
            onUpdateOrderTracking={handleUpdateOrderTracking}
            onMarkDelivered={(o) =>
              askConfirm(
                {
                  title: t.admin.delivery.confirmDelivered,
                  subject: `${o.orderNumber} · ${o.customer.fullName}`,
                  changes: [{ label: t.admin.delivery.colAction, from: t.admin.delivery.onTheWay, to: t.admin.delivery.delivered }],
                },
                () => handleStatusChange(o.id, 'delivered')
              )
            }
            onConfirm={askConfirm}
            onNotice={(message) => {
              setSyncMessage(message);
              setTimeout(() => setSyncMessage(null), 4000);
            }}
          />
        )}

        {currentView === 'customers' && (
          <AdminCustomersTab orders={orders} customers={customers} onZoomImage={setZoomedImage} />
        )}

        {/* Pricing and Stock share one table component (so unsaved prices survive switching) */}
        {isProductsView && (
          <>
            <div className="lg:shrink-0">
            <AdminMetrics
              products={products}
              totalStock={totalStock}
              soldOutCount={soldOutCount}
              lowStockCount={lowStockCount}
            />
            </div>
            <AdminProductsTab
              mode={currentView}
              onSavePrices={handleSavePrices}
              products={products}
              filteredProducts={filteredProducts}
              productTypes={productTypes}
              selectedCategory={selectedCategory}
              onChangeSelectedCategory={setSelectedCategory}
              stockFilter={stockFilter}
              onChangeStockFilter={setStockFilter}
              searchQuery={searchQuery}
              onChangeSearchQuery={setSearchQuery}
              lowStockCount={lowStockCount}
              soldOutCount={soldOutCount}
              getUnitLandedCost={getUnitLandedCost}
              getUnitMinSellPrice={getUnitMinSellPrice}
              getUnitNetProfit={getUnitNetProfit}
              onZoomImage={setZoomedImage}
              onToggleFeatured={handleToggleFeatured}
              onStockDelta={handleStockDelta}
              onMarkOneSold={handleMarkOneSold}
              onMarkSoldOut={handleMarkSoldOut}
              onQuickRestock={handleQuickRestock}
              onOpenEditModal={openEditModal}
              onDeleteProduct={handleDeleteProduct}
            />
          </>
        )}

        {currentView === 'types' && (
          <AdminProductTypesTab
            products={products}
            productTypes={productTypes}
            newTypeName={newTypeName}
            onChangeNewTypeName={setNewTypeName}
            newTypeDesc={newTypeDesc}
            onChangeNewTypeDesc={setNewTypeDesc}
            onAddProductType={handleAddProductType}
            onDeleteProductType={handleDeleteProductType}
          />
        )}

        {currentView === 'analytics' && (
          <AdminAnalyticsTab
            products={products}
            productTypes={productTypes}
            shippingCostPerPiece={shippingCostPerPiece}
            onChangeShippingCost={setShippingCostPerPiece}
            analyticsTimeframe={analyticsTimeframe}
            onChangeTimeframe={handleChangeTimeframe}
            analyticsOrderScope={analyticsOrderScope}
            onChangeOrderScope={setAnalyticsOrderScope}
            totalStock={totalStock}
            totalInventoryBaseCost={totalInventoryBaseCost}
            totalInventoryLandedCost={totalInventoryLandedCost}
            totalExpectedRevenue={totalExpectedRevenue}
            totalExpectedNetProfit={totalExpectedNetProfit}
            expectedMarginPercent={expectedMarginPercent}
            analyticsFilteredOrders={analyticsFilteredOrders}
            realizedOrderStats={realizedOrderStats}
            getUnitLandedCost={getUnitLandedCost}
          />
        )}

        {currentView === 'links' && (
          <AdminLinksTab
            storeLinks={storeLinks}
            onChangeStoreLinks={setStoreLinks}
            onUpdateStoreLink={handleUpdateStoreLink}
            onDeleteStoreLink={handleDeleteStoreLink}
            newLinkKey={newLinkKey}
            onChangeNewLinkKey={setNewLinkKey}
            newLinkLabel={newLinkLabel}
            onChangeNewLinkLabel={setNewLinkLabel}
            newLinkUrl={newLinkUrl}
            onChangeNewLinkUrl={setNewLinkUrl}
            newLinkCategory={newLinkCategory}
            onChangeNewLinkCategory={setNewLinkCategory}
            onAddNewStoreLink={handleAddNewStoreLink}
          />
        )}

        {currentView === 'homepage' && <AdminHomepageTab products={products} onNotify={setSyncMessage} />}
      </AdminShell>

      {/* Status toasts: fixed so they never push the page content down */}
      {syncFailure && (
        <div
          role="alert"
          className={`fixed right-4 z-50 flex max-w-sm items-start gap-3 rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm text-slate-800 shadow-lg ${
            syncMessage ? 'bottom-24' : 'bottom-4'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <div className="flex-1 space-y-2">
            <p>
              <span className="font-semibold">Not saved to the database:</span> could not{' '}
              {syncFailure.kind === 'delete' ? 'delete' : 'save'} &ldquo;{syncFailure.productName}&rdquo;.
              {syncFailure.pendingCount > 1 && ` ${syncFailure.pendingCount} changes are waiting.`} The change is
              kept in this browser only. Customers on other devices do not see it yet.
            </p>
            <button
              type="button"
              onClick={() => void handleRetrySync()}
              disabled={isRetryingSync}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRetryingSync ? 'animate-spin' : ''}`} />
              {isRetryingSync ? 'Retrying…' : 'Retry now'}
            </button>
          </div>
        </div>
      )}
      {syncMessage && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 flex max-w-sm items-start gap-3 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm text-slate-800 shadow-lg"
        >
          <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <span className="flex-1">{syncMessage}</span>
          <button
            type="button"
            onClick={() => setSyncMessage(null)}
            className="rounded-md p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Modals mount only while open, so their code is fetched on first use */}
      {isModalOpen && (
        <AdminProductModal
          isOpen
          editingId={editingId}
          form={form}
          productTypes={productTypes}
          onClose={() => setIsModalOpen(false)}
          onChangeForm={setForm}
          onSaveProduct={handleSaveProduct}
          onZoomImage={setZoomedImage}
          lock={editLock}
        />
      )}

      {isManualOrderOpen && (
        <AdminManualOrderModal
          isOpen
          onClose={() => setIsManualOrderOpen(false)}
          products={products}
          customers={customers}
          manualSource={manualSource}
          onChangeManualSource={setManualSource}
          manualCustName={manualCustName}
          onChangeManualCustName={setManualCustName}
          manualCustPhone={manualCustPhone}
          onChangeManualCustPhone={setManualCustPhone}
          manualCustAddress={manualCustAddress}
          onChangeManualCustAddress={setManualCustAddress}
          manualDeliveryZone={manualDeliveryZone}
          onChangeManualDeliveryZone={setManualDeliveryZone}
          manualPaymentMethod={manualPaymentMethod}
          onChangeManualPaymentMethod={setManualPaymentMethod}
          manualTrxId={manualTrxId}
          onChangeManualTrxId={setManualTrxId}
          manualSenderPhone={manualSenderPhone}
          onChangeManualSenderPhone={setManualSenderPhone}
          manualSelectedProductId={manualSelectedProductId}
          onChangeManualSelectedProductId={setManualSelectedProductId}
          manualSelectedQty={manualSelectedQty}
          onChangeManualSelectedQty={setManualSelectedQty}
          manualItems={manualItems}
          onUpdateManualItems={setManualItems}
          onAddManualItem={handleAddManualItem}
          onRemoveManualItem={handleRemoveManualItem}
          onSubmitManualOrder={handleSubmitManualOrder}
        />
      )}

      {zoomedImage && (
        <AdminImageZoomModal isOpen image={zoomedImage} onClose={() => setZoomedImage(null)} />
      )}

      {productToDelete && (
        <AdminDeleteProductModal
          product={productToDelete}
          onCancel={() => setProductToDelete(null)}
          onConfirmDelete={handleConfirmDeleteProduct}
        />
      )}

      {confirmRequest && <AdminConfirmActionModal request={confirmRequest} onCancel={cancelConfirm} />}
    </>
  );
}
