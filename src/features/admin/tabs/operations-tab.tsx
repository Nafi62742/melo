'use client';

/**
 * Operations admin tab with four sub-tabs: supplier sourcing, overhead expenses, tasks, and notes.
 * Persisted in `localStorage` only (`melo_business_*` keys) and never synced to Supabase.
 */

import React, { useState, useEffect } from 'react';
import {
  Package,
  DollarSign,
  CheckSquare,
  FileText,
  Plus,
  Trash2,
  Save,
  CheckCircle,
} from 'lucide-react';
import { useI18n } from '@/core/i18n/i18n.context';
import { fill } from '@/core/i18n/fill';
import { adminTheme } from '../admin.palette';

/** Tracked supplier/product sourcing entry saved in `localStorage`. */
export interface SourcingItem {
  id: string;
  name: string;
  category: 'gadgets' | 'toys' | 'jewellery' | 'packaging';
  supplier: string;
  sourceUrl?: string;
  /** Supplier unit price in CNY (¥). */
  unitCostCNY: number;
  /** Estimated landed cost per unit in BDT (৳). */
  estLandedBDT: number;
  /** Minimum order quantity (pieces). */
  moq: number;
  status: 'researching' | 'sample_ordered' | 'bulk_ordered' | 'in_transit' | 'received';
  trackingNumber?: string;
  notes?: string;
}

/** Business overhead expense record saved in `localStorage`. */
export interface BusinessExpense {
  id: string;
  title: string;
  category: 'packaging' | 'courier_deposit' | 'marketing' | 'logistics' | 'other';
  /** Expense amount in BDT (৳). */
  amountBDT: number;
  /** ISO date string (`YYYY-MM-DD`). */
  date: string;
  notes?: string;
}

/** Checklist item for internal operations tasks saved in `localStorage`. */
export interface BusinessTask {
  id: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  completed: boolean;
}

const DEFAULT_SOURCING: SourcingItem[] = [
  {
    id: 'src-1',
    name: 'Astronaut Ambient Galaxy Desk Lamp',
    category: 'gadgets',
    supplier: 'Shenzhen Yisheng Tech (1688)',
    sourceUrl: 'https://1688.com',
    unitCostCNY: 28,
    estLandedBDT: 650,
    moq: 20,
    status: 'sample_ordered',
    trackingNumber: 'CN-894124982',
    notes: 'Sample coming via air courier for photoshoot and video reels.',
  },
  {
    id: 'src-2',
    name: 'Magnetic Titanium Fidget Slider Toy',
    category: 'toys',
    supplier: 'Dongguan Precision EDC Toys',
    sourceUrl: 'https://1688.com',
    unitCostCNY: 18,
    estLandedBDT: 420,
    moq: 30,
    status: 'researching',
    notes: 'Very high engagement on TikTok/Instagram Reels. Target retail: ৳850.',
  },
  {
    id: 'src-3',
    name: 'Transparent Silicone Earring Cushions (Bulk)',
    category: 'jewellery',
    supplier: 'Yiwu Jewelry Findings Co.',
    unitCostCNY: 0.6,
    estLandedBDT: 20,
    moq: 500,
    status: 'received',
    notes: 'Standard painless cushion pads included with every MELO ear clip pair.',
  },
];

const DEFAULT_EXPENSES: BusinessExpense[] = [
  {
    id: 'exp-1',
    title: 'Custom Gold-Foil Velvet Jewellery Pouches (500 pcs)',
    category: 'packaging',
    amountBDT: 8500,
    date: '2026-11-01',
    notes: 'Packaging supplier in Old Dhaka',
  },
  {
    id: 'exp-2',
    title: 'Steadfast Courier COD Advance Deposit',
    category: 'courier_deposit',
    amountBDT: 5000,
    date: '2026-11-03',
    notes: 'Merchant balance for nationwide shipments',
  },
  {
    id: 'exp-3',
    title: 'Meta Ads Launch Campaign (Instagram & Facebook)',
    category: 'marketing',
    amountBDT: 6500,
    date: '2026-11-05',
    notes: 'Targeting Dhaka, Chittagong & Sylhet',
  },
];

const DEFAULT_TASKS: BusinessTask[] = [
  {
    id: 'tsk-1',
    title: 'Unbox and inspect galaxy lamp gadget samples upon arrival',
    priority: 'high',
    completed: false,
  },
  {
    id: 'tsk-2',
    title: 'Finalize pricing matrix for fidget toys and desk novelties',
    priority: 'high',
    completed: false,
  },
  {
    id: 'tsk-3',
    title: 'Design custom MELO unboxing thank-you card in Canva',
    priority: 'medium',
    completed: true,
  },
  {
    id: 'tsk-4',
    title: 'Negotiate volume discount on 316L stainless steel rings with supplier',
    priority: 'low',
    completed: false,
  },
];

const DEFAULT_NOTES = `MELO BUSINESS STRATEGY & OPERATIONS NOTES
==========================================
1. Brand Verticals:
   - Dainty French Light Luxury Jewellery (painless clips & 316L steel)
   - Aesthetic Desk Gadgets (ambient lamps, novelty tech, chargers)
   - Tactile Toys & Collectibles (fidget sliders, blind boxes)

2. Shipping & Delivery Guidelines:
   - Inside Dhaka: ৳70 (Steadfast 24h delivery)
   - Outside Dhaka: ৳130 (2-4 days)
   - Packaging rule: All fragile gadgets get double bubble wrap.
   - All jewelry gets velvet pouch + seal.

3. Supplier WeChat / Contacts:
   - Yiwu Findings Agent: wxid_yiwujewels99
   - Shenzhen Electronics Agent: sales@yishengtech.cn
   - Local Packaging Vendor: 01711-XXXXXX (Old Dhaka)`;

/** Local-only operations workspace managing sourcing, expenses, tasks, and strategy notes. */
export function AdminOperationsTab() {
  const { t } = useI18n();
  const to = t.admin.ops;
  const sourcingCategoryLabel: Record<SourcingItem['category'], string> = {
    gadgets: to.catGadgets,
    toys: to.catToys,
    jewellery: to.catJewellery,
    packaging: to.catPackaging,
  };
  const sourcingStatusLabel: Record<SourcingItem['status'], string> = {
    researching: to.stResearching,
    sample_ordered: to.stSample,
    bulk_ordered: to.stBulk,
    in_transit: to.stTransit,
    received: to.stReceived,
  };
  const expenseCategoryLabel: Record<BusinessExpense['category'], string> = {
    packaging: to.expPackaging,
    courier_deposit: to.expCourier,
    marketing: to.expMarketing,
    logistics: to.expLogistics,
    other: to.expOther,
  };
  const priorityLabel: Record<BusinessTask['priority'], string> = { high: to.high, medium: to.medium, low: to.low };
  const [subTab, setSubTab] = useState<'sourcing' | 'expenses' | 'tasks' | 'notes'>('sourcing');

  // Sourcing State
  const [sourcingItems, setSourcingItems] = useState<SourcingItem[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_SOURCING;
    try {
      const stored = localStorage.getItem('melo_business_sourcing');
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    return DEFAULT_SOURCING;
  });

  // Expense State
  const [expenses, setExpenses] = useState<BusinessExpense[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_EXPENSES;
    try {
      const stored = localStorage.getItem('melo_business_expenses');
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    return DEFAULT_EXPENSES;
  });

  // Task State
  const [tasks, setTasks] = useState<BusinessTask[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_TASKS;
    try {
      const stored = localStorage.getItem('melo_business_tasks');
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    return DEFAULT_TASKS;
  });

  // Notes State
  const [notes, setNotes] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_NOTES;
    return localStorage.getItem('melo_business_notes') || DEFAULT_NOTES;
  });
  const [notesSaved, setNotesSaved] = useState(false);

  // New Sourcing Modal / Inline Form
  const [isAddingSourcing, setIsAddingSourcing] = useState(false);
  const [newSrcName, setNewSrcName] = useState('');
  const [newSrcCat, setNewSrcCat] = useState<SourcingItem['category']>('gadgets');
  const [newSrcSupplier, setNewSrcSupplier] = useState('');
  const [newSrcCny, setNewSrcCny] = useState('');
  const [newSrcBdt, setNewSrcBdt] = useState('');
  const [newSrcMoq, setNewSrcMoq] = useState('10');
  const [newSrcStatus, setNewSrcStatus] = useState<SourcingItem['status']>('researching');
  const [newSrcNotes, setNewSrcNotes] = useState('');

  // New Expense Form
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [newExpTitle, setNewExpTitle] = useState('');
  const [newExpCat, setNewExpCat] = useState<BusinessExpense['category']>('packaging');
  const [newExpAmount, setNewExpAmount] = useState('');
  const [newExpNotes, setNewExpNotes] = useState('');

  // New Task Form
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<BusinessTask['priority']>('medium');

  // Persistence effects
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('melo_business_sourcing', JSON.stringify(sourcingItems));
    }
  }, [sourcingItems]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('melo_business_expenses', JSON.stringify(expenses));
    }
  }, [expenses]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('melo_business_tasks', JSON.stringify(tasks));
    }
  }, [tasks]);

  const handleSaveNotes = () => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('melo_business_notes', notes);
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 2500);
    }
  };

  // Add Sourcing Item
  const handleAddSourcing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSrcName.trim()) return;

    const newItem: SourcingItem = {
      id: `src-${Date.now()}`,
      name: newSrcName.trim(),
      category: newSrcCat,
      supplier: newSrcSupplier.trim() || to.unknownSupplier,
      unitCostCNY: Number(newSrcCny) || 0,
      estLandedBDT: Number(newSrcBdt) || 0,
      moq: Number(newSrcMoq) || 1,
      status: newSrcStatus,
      notes: newSrcNotes.trim(),
    };

    setSourcingItems([newItem, ...sourcingItems]);
    setNewSrcName('');
    setNewSrcSupplier('');
    setNewSrcCny('');
    setNewSrcBdt('');
    setNewSrcNotes('');
    setIsAddingSourcing(false);
  };

  // Add Expense
  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExpTitle.trim() || !newExpAmount) return;

    const newExp: BusinessExpense = {
      id: `exp-${Date.now()}`,
      title: newExpTitle.trim(),
      category: newExpCat,
      amountBDT: Math.round(Number(newExpAmount)),
      date: new Date().toISOString().slice(0, 10),
      notes: newExpNotes.trim(),
    };

    setExpenses([newExp, ...expenses]);
    setNewExpTitle('');
    setNewExpAmount('');
    setNewExpNotes('');
    setIsAddingExpense(false);
  };

  // Add Task
  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    const newTask: BusinessTask = {
      id: `tsk-${Date.now()}`,
      title: newTaskTitle.trim(),
      priority: newTaskPriority,
      completed: false,
    };

    setTasks([newTask, ...tasks]);
    setNewTaskTitle('');
  };

  const toggleTask = (id: string) => {
    setTasks(
      tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const deleteTask = (id: string) => {
    setTasks(tasks.filter((t) => t.id !== id));
  };

  const deleteSourcingItem = (id: string) => {
    if (confirm(to.deleteSourcingConfirm)) {
      setSourcingItems(sourcingItems.filter((i) => i.id !== id));
    }
  };

  const deleteExpense = (id: string) => {
    if (confirm(to.deleteExpenseConfirm)) {
      setExpenses(expenses.filter((e) => e.id !== id));
    }
  };

  const totalExpenseBDT = expenses.reduce((sum, e) => sum + e.amountBDT, 0);

  return (
    <div className="space-y-6">
      {/* Overview Info Header */}
      <div className="bg-white border border-slate-200 p-4 sm:p-5 rounded-xl shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Quick Metrics */}
          <div className="flex items-center gap-3">
            <div className="bg-white border border-slate-200 px-3.5 py-2 text-center rounded-lg shadow-2xs">
              <span className="text-xs font-medium text-slate-500 block">
                {t.admin.operationsTab.sourcedItems}
              </span>
              <span className="text-lg font-bold text-slate-900">
                {sourcingItems.length}
              </span>
            </div>
            <div className="bg-white border border-slate-200 px-3.5 py-2 text-center rounded-lg shadow-2xs">
              <span className="text-xs font-medium text-slate-500 block">
                {t.admin.operationsTab.loggedOverhead}
              </span>
              <span className="text-lg font-bold text-slate-700">
                ৳{totalExpenseBDT.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Sub-Tabs Navigation */}
        <div className="flex items-center gap-2 border-t border-slate-200 mt-4 pt-4 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setSubTab('sourcing')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium whitespace-nowrap transition cursor-pointer rounded-lg ${
              subTab === 'sourcing'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-500 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5 text-slate-500" />
            <span>{t.admin.operationsTab.tabSourcing} ({sourcingItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium whitespace-nowrap transition cursor-pointer rounded-lg ${
              subTab === 'expenses'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-500 hover:text-slate-900'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5 text-slate-500" />
            <span>{t.admin.operationsTab.tabExpenses} (৳{totalExpenseBDT.toLocaleString()})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('tasks')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium whitespace-nowrap transition cursor-pointer rounded-lg ${
              subTab === 'tasks'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-500 hover:text-slate-900'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5 text-slate-500" />
            <span>
              {t.admin.operationsTab.tabTasks} ({tasks.filter((tItem) => !tItem.completed).length}/{tasks.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('notes')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium whitespace-nowrap transition cursor-pointer rounded-lg ${
              subTab === 'notes'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-500 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>{t.admin.operationsTab.tabNotes}</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1. SOURCING & SUPPLIERS                                                   */}
      {/* ========================================================================= */}
      {subTab === 'sourcing' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-slate-900">
              {t.admin.operationsTab.sourcingTitle}
            </h3>
            <button
              type="button"
              onClick={() => setIsAddingSourcing(!isAddingSourcing)}
              className={adminTheme.button.primary}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAddingSourcing ? t.admin.operationsTab.closeForm : t.admin.operationsTab.logSourcedItem}</span>
            </button>
          </div>

          {/* Add Sourcing Form */}
          {isAddingSourcing && (
            <form
              onSubmit={handleAddSourcing}
              className="bg-white border border-slate-900 p-4 space-y-3 rounded-xl shadow-xs"
            >
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                {to.newSourced}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {to.itemName}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={to.itemPlaceholder}
                    value={newSrcName}
                    onChange={(e) => setNewSrcName(e.target.value)}
                    className="w-full border border-slate-200 px-3 py-2 text-xs rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {to.vertical}
                  </label>
                  <select
                    value={newSrcCat}
                    onChange={(e) => setNewSrcCat(e.target.value as SourcingItem['category'])}
                    className="w-full border border-slate-200 bg-white px-3 py-2 text-xs rounded-lg"
                  >
                    <option value="gadgets">{to.catGadgets}</option>
                    <option value="toys">{to.catToys}</option>
                    <option value="jewellery">{to.catJewellery}</option>
                    <option value="packaging">{to.catPackaging}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {to.supplierSource}
                  </label>
                  <input
                    type="text"
                    placeholder={to.supplierPlaceholder}
                    value={newSrcSupplier}
                    onChange={(e) => setNewSrcSupplier(e.target.value)}
                    className="w-full border border-slate-200 px-3 py-2 text-xs rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {to.unitCostCny}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="25.0"
                    value={newSrcCny}
                    onChange={(e) => setNewSrcCny(e.target.value)}
                    className="w-full border border-slate-200 px-3 py-2 text-xs rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {to.landedBdt}
                  </label>
                  <input
                    type="number"
                    placeholder="580"
                    value={newSrcBdt}
                    onChange={(e) => setNewSrcBdt(e.target.value)}
                    className="w-full border border-slate-200 px-3 py-2 text-xs rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {to.moqStatus}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder={to.moq}
                      value={newSrcMoq}
                      onChange={(e) => setNewSrcMoq(e.target.value)}
                      className="w-20 border border-slate-200 px-3 py-2 text-xs rounded-lg"
                    />
                    <select
                      value={newSrcStatus}
                      onChange={(e) => setNewSrcStatus(e.target.value as SourcingItem['status'])}
                      className="flex-1 border border-slate-200 bg-white px-2 py-2 text-xs rounded-lg"
                    >
                      <option value="researching">{to.stResearching}</option>
                      <option value="sample_ordered">{to.stSample}</option>
                      <option value="bulk_ordered">{to.stBulk}</option>
                      <option value="in_transit">{to.stTransit}</option>
                      <option value="received">{to.stReceived}</option>
                    </select>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {to.notesSpecs}
                </label>
                <input
                  type="text"
                  placeholder={to.notesPlaceholder}
                  value={newSrcNotes}
                  onChange={(e) => setNewSrcNotes(e.target.value)}
                  className="w-full border border-slate-200 px-3 py-2 text-xs rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddingSourcing(false)}
                  className={adminTheme.button.secondary}
                >
                  {t.admin.modals.cancel}
                </button>
                <button
                  type="submit"
                  className={adminTheme.button.primary}
                >
                  {t.admin.operationsTab.saveSourcingItem}
                </button>
              </div>
            </form>
          )}

          {/* Sourcing Items Table */}
          <div className="bg-white border border-slate-200 overflow-x-auto rounded-xl shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-4">{to.colItem}</th>
                  <th className="py-3 px-4">{to.colSupplier}</th>
                  <th className="py-3 px-4">{to.colUnitCost}</th>
                  <th className="py-3 px-4">{to.colLanded}</th>
                  <th className="py-3 px-4">{to.moq}</th>
                  <th className="py-3 px-4">{t.admin.common.status}</th>
                  <th className="py-3 px-4">{t.admin.common.notes}</th>
                  <th className="py-3 px-4 text-right">{t.admin.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sourcingItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{item.name}</div>
                      <span className="inline-block mt-0.5 text-[9px] uppercase tracking-wider font-bold px-1.5 py-0.5 bg-stone-100 text-slate-500">
                        {sourcingCategoryLabel[item.category]}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {item.supplier}
                      {item.trackingNumber && (
                        <div className="text-[10px] font-mono text-slate-700">
                          {fill(to.trk, { n: item.trackingNumber })}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-medium text-slate-900">
                      ¥{item.unitCostCNY}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-700">
                      ৳{item.estLandedBDT}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">{item.moq} {t.admin.common.pcs}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-sm ${
                          item.status === 'received'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : item.status === 'in_transit'
                            ? 'bg-blue-50 text-blue-800 border border-blue-200'
                            : item.status === 'sample_ordered'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {sourcingStatusLabel[item.status]}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 max-w-xs wrap-anywhere">
                      {item.notes || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => deleteSourcingItem(item.id)}
                        className="text-stone-400 hover:text-red-700 transition p-1"
                        title={to.deleteRecord}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. OVERHEAD & OPERATING EXPENSES                                          */}
      {/* ========================================================================= */}
      {subTab === 'expenses' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-medium text-slate-900">
                {t.admin.operationsTab.expensesTitle}
              </h3>
              <p className="text-xs text-slate-500">
                {t.admin.operationsTab.expensesSub}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAddingExpense(!isAddingExpense)}
              className={adminTheme.button.primary}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAddingExpense ? t.admin.operationsTab.closeForm : t.admin.operationsTab.logExpense}</span>
            </button>
          </div>

          {/* Add Expense Form */}
          {isAddingExpense && (
            <form
              onSubmit={handleAddExpense}
              className="bg-white border border-slate-900 p-4 space-y-3 rounded-xl shadow-xs"
            >
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                {to.recordExpense}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {to.expenseTitle}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={to.expensePlaceholder}
                    value={newExpTitle}
                    onChange={(e) => setNewExpTitle(e.target.value)}
                    className="w-full border border-slate-200 px-3 py-2 text-xs rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {t.admin.common.category}
                  </label>
                  <select
                    value={newExpCat}
                    onChange={(e) => setNewExpCat(e.target.value as BusinessExpense['category'])}
                    className="w-full border border-slate-200 bg-white px-3 py-2 text-xs rounded-lg"
                  >
                    <option value="packaging">{to.expPackaging}</option>
                    <option value="courier_deposit">{to.expCourier}</option>
                    <option value="marketing">{to.expMarketing}</option>
                    <option value="logistics">{to.expLogistics}</option>
                    <option value="other">{to.expOther}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {to.amountReq}
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="2500"
                    value={newExpAmount}
                    onChange={(e) => setNewExpAmount(e.target.value)}
                    className="w-full border border-slate-200 px-3 py-2 text-xs rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {t.admin.common.notes}
                </label>
                <input
                  type="text"
                  placeholder={to.receiptPlaceholder}
                  value={newExpNotes}
                  onChange={(e) => setNewExpNotes(e.target.value)}
                  className="w-full border border-slate-200 px-3 py-2 text-xs rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsAddingExpense(false)}
                  className={adminTheme.button.secondary}
                >
                  {t.admin.modals.cancel}
                </button>
                <button
                  type="submit"
                  className={adminTheme.button.primary}
                >
                  {t.admin.operationsTab.saveExpense}
                </button>
              </div>
            </form>
          )}

          {/* Expenses List */}
          <div className="bg-white border border-slate-200 overflow-x-auto rounded-xl shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-4">{t.admin.common.date}</th>
                  <th className="py-3 px-4">{to.colExpenseTitle}</th>
                  <th className="py-3 px-4">{t.admin.common.category}</th>
                  <th className="py-3 px-4">{to.amount}</th>
                  <th className="py-3 px-4">{t.admin.common.notes}</th>
                  <th className="py-3 px-4 text-right">{t.admin.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50 transition">
                    <td className="py-3.5 px-4 font-mono text-slate-500">{exp.date}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{exp.title}</td>
                    <td className="py-3.5 px-4">
                      <span className="inline-block text-[9px] uppercase tracking-wider font-bold px-1.5 py-0.5 bg-stone-100 text-slate-500 rounded">
                        {expenseCategoryLabel[exp.category]}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      ৳{exp.amountBDT.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">{exp.notes || '—'}</td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => deleteExpense(exp.id)}
                        className="text-stone-400 hover:text-red-700 transition p-1 rounded-full hover:bg-red-50 cursor-pointer"
                        title={to.deleteExpense}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. INTERNAL TASKS                                                         */}
      {/* ========================================================================= */}
      {subTab === 'tasks' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-slate-900">
              {t.admin.operationsTab.tasksTitle}
            </h3>
          </div>

          {/* Quick Add Task */}
          <form onSubmit={handleAddTask} className="flex gap-2">
            <input
              type="text"
              required
              placeholder={t.admin.operationsTab.addTaskPlaceholder}
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              className="flex-1 border border-slate-200 bg-white px-3.5 py-2 text-xs rounded-lg"
            />
            <select
              value={newTaskPriority}
              onChange={(e) => setNewTaskPriority(e.target.value as BusinessTask['priority'])}
              className="border border-slate-200 bg-white px-3 py-2 text-xs rounded-lg"
            >
              <option value="high">{to.prHigh}</option>
              <option value="medium">{to.prMedium}</option>
              <option value="low">{to.prLow}</option>
            </select>
            <button
              type="submit"
              className={adminTheme.button.primary}
            >
              {t.admin.operationsTab.addTaskBtn}
            </button>
          </form>

          {/* Tasks List */}
          <div className="bg-white border border-slate-200 divide-y divide-slate-200 rounded-xl shadow-xs overflow-hidden">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="flex items-center justify-between p-3.5 hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => toggleTask(task.id)}
                    className="accent-slate-900 h-4 w-4 cursor-pointer rounded"
                  />
                  <span
                    className={`text-xs ${
                      task.completed
                        ? 'line-through text-stone-400'
                        : 'text-slate-900 font-medium'
                    }`}
                  >
                    {task.title}
                  </span>
                  <span
                    className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded ${
                      task.priority === 'high'
                        ? 'bg-red-50 text-red-700'
                        : task.priority === 'medium'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {priorityLabel[task.priority]}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteTask(task.id)}
                  className="text-stone-400 hover:text-red-700 p-1 rounded-full hover:bg-red-50 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. BUSINESS NOTES & STRATEGY                                              */}
      {/* ========================================================================= */}
      {subTab === 'notes' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-medium text-slate-900">
                {t.admin.operationsTab.notesTitle}
              </h3>
              <p className="text-xs text-slate-500">
                {t.admin.operationsTab.notesSub}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveNotes}
              className={adminTheme.button.primary}
            >
              {notesSaved ? <CheckCircle className="w-3.5 h-3.5 text-emerald-300" /> : <Save className="w-3.5 h-3.5" />}
              <span>{notesSaved ? t.admin.operationsTab.notesSaved : t.admin.operationsTab.saveNotes}</span>
            </button>
          </div>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={16}
            className="w-full border border-slate-200 bg-white p-4 font-mono text-xs text-slate-900 leading-relaxed focus:outline-none focus:border-slate-400 rounded-xl shadow-xs"
          />
        </div>
      )}
    </div>
  );
}
