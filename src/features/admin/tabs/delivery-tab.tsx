'use client';

/**
 * Delivery admin page.
 * - Shipments: confirmed orders to ship, parcels on the way and delivered ones, with what the customer
 *   paid for delivery against what the courier really charged.
 * - Rates & couriers: the delivery prices customers see, plus each courier's real merchant rates.
 */

import React, { useMemo, useState } from 'react';
import { ExternalLink, Pencil, Plus, RefreshCw, Search, Trash2, Truck } from 'lucide-react';
import { Order, OrderTrackingUpdate } from '@/core/models/order.model';
import { CourierRate, DeliverySettings } from '@/core/models/delivery.model';
import { DeliveryZone } from '@/core/models/order.model';
import { useDeliverySettings, deliverySettingsService } from '@/core/services/delivery-settings.service';
import { cashToCollect, chargedForDelivery, estimateCourierCost } from '@/core/utils/delivery.util';
import { formatBDT } from '@/core/utils/currency.util';
import { useI18n } from '@/core/i18n/i18n.context';
import { AdminDispatchModal } from '../modals/dispatch-modal';
import type { ConfirmRequest } from '../modals/confirm-action-modal';

type ShipmentFilter = 'toShip' | 'onTheWay' | 'delivered' | 'all';
type View = 'shipments' | 'rates';

interface AdminDeliveryTabProps {
  orders: Order[];
  onRefreshOrders: () => void;
  onUpdateOrderTracking: (orderId: string, tracking: OrderTrackingUpdate) => void;
  onMarkDelivered: (order: Order) => void;
  /** Shows the shared confirmation popup; `action` runs after the admin confirms. */
  onConfirm: (request: Omit<ConfirmRequest, 'onConfirm'>, action: () => void) => void;
  onNotice: (message: string) => void;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const shippingStage = (o: Order): Exclude<ShipmentFilter, 'all'> | null =>
  o.status === 'confirmed' ? 'toShip' : o.status === 'dispatched' ? 'onTheWay' : o.status === 'delivered' ? 'delivered' : null;

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/10';
const numberClass = `${inputClass} tabular-nums`;

export function AdminDeliveryTab({
  orders,
  onRefreshOrders,
  onUpdateOrderTracking,
  onMarkDelivered,
  onConfirm,
  onNotice,
}: AdminDeliveryTabProps) {
  const { t } = useI18n();
  const td = t.admin.delivery;
  const settings = useDeliverySettings();
  const [view, setView] = useState<View>('shipments');
  const [filter, setFilter] = useState<ShipmentFilter>('toShip');
  const [query, setQuery] = useState('');
  const [dispatchOrder, setDispatchOrder] = useState<Order | null>(null);
  // Captured once so the 30-day window and "days on the way" stay stable between renders.
  const [nowMs] = useState(() => Date.now());

  const shipments = useMemo(() => orders.filter((o) => shippingStage(o) !== null), [orders]);
  const counts = useMemo(() => {
    const c = { toShip: 0, onTheWay: 0, delivered: 0, all: shipments.length };
    shipments.forEach((o) => {
      const stage = shippingStage(o);
      if (stage) c[stage] += 1;
    });
    return c;
  }, [shipments]);

  const last30 = useMemo(() => {
    const delivered = shipments.filter(
      (o) => o.status === 'delivered' && nowMs - new Date(o.deliveredAt || o.createdAt).getTime() <= 30 * DAY_MS
    );
    const withCost = delivered.filter((o) => typeof o.courierCost === 'number');
    const profit = withCost.reduce((sum, o) => sum + chargedForDelivery(o) - (o.courierCost ?? 0), 0);
    return { delivered: delivered.length, profit, missing: delivered.length - withCost.length };
  }, [shipments, nowMs]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shipments
      .filter((o) => filter === 'all' || shippingStage(o) === filter)
      .filter(
        (o) =>
          !q ||
          o.orderNumber.toLowerCase().includes(q) ||
          o.customer.fullName.toLowerCase().includes(q) ||
          o.customer.phone.includes(q) ||
          (o.trackingNumber || '').toLowerCase().includes(q)
      )
      // Oldest first while waiting to ship (fair queue); newest first otherwise.
      .sort((a, b) =>
        filter === 'toShip'
          ? a.createdAt.localeCompare(b.createdAt)
          : (b.dispatchedAt || b.createdAt).localeCompare(a.dispatchedAt || a.createdAt)
      );
  }, [shipments, filter, query]);

  const courierFor = (o: Order) =>
    settings.couriers.find((c) => c.name.toLowerCase() === (o.courierName || '').toLowerCase()) ??
    (o.courierName ? undefined : settings.couriers.find((c) => c.key === settings.defaultCourier));

  const daysText = (o: Order) => {
    if (o.status === 'delivered' && o.deliveredAt)
      return td.deliveredOn.replace('{date}', new Date(o.deliveredAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
    if (o.status === 'dispatched' && o.dispatchedAt) {
      const days = Math.floor((nowMs - new Date(o.dispatchedAt).getTime()) / DAY_MS);
      return days <= 0 ? td.sentToday : td.daysOnTheWay.replace('{n}', String(days));
    }
    return '';
  };

  const metrics = [
    { label: td.metricToShip, value: String(counts.toShip), tone: counts.toShip > 0 ? 'text-amber-700' : 'text-slate-900' },
    { label: td.metricOnTheWay, value: String(counts.onTheWay), tone: 'text-sky-700' },
    { label: td.metricDelivered, value: String(last30.delivered), tone: 'text-emerald-700' },
    {
      label: td.metricProfit,
      value: formatBDT(last30.profit),
      tone: last30.profit < 0 ? 'text-rose-700' : 'text-slate-900',
      hint: last30.missing > 0 ? td.metricMissingCost.replace('{n}', String(last30.missing)) : td.metricProfitHint,
    },
  ];

  const filters: { key: ShipmentFilter; label: string }[] = [
    { key: 'toShip', label: td.toShip },
    { key: 'onTheWay', label: td.onTheWay },
    { key: 'delivered', label: td.delivered },
    { key: 'all', label: td.all },
  ];

  return (
    <div className="space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
      {/* View switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 lg:shrink-0">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-2xs" role="tablist">
          {(['shipments', 'rates'] as View[]).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition cursor-pointer ${
                view === v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {v === 'shipments' ? td.tabShipments : td.tabRates}
            </button>
          ))}
        </div>
        {view === 'shipments' && (
          <button
            type="button"
            onClick={onRefreshOrders}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4 text-slate-500" />
            {td.refresh}
          </button>
        )}
      </div>

      {view === 'rates' ? (
        <RatesEditor key={JSON.stringify(settings)} settings={settings} onConfirm={onConfirm} onNotice={onNotice} />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:shrink-0 xl:grid-cols-4">
            {metrics.map((m) => (
              <div key={m.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
                <dt className="text-xs font-medium text-slate-500">{m.label}</dt>
                <dd className={`mt-1 text-xl font-semibold tabular-nums ${m.tone}`}>{m.value}</dd>
                {m.hint && <dd className="mt-0.5 text-[11px] leading-snug text-slate-500">{m.hint}</dd>}
              </div>
            ))}
          </dl>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
            <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5 lg:shrink-0 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-wrap items-center gap-1">
                {filters.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFilter(f.key)}
                    aria-pressed={filter === f.key}
                    className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                      filter === f.key ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        filter === f.key ? 'bg-white/15 text-white' : 'bg-slate-200/70 text-slate-600'
                      }`}
                    >
                      {counts[f.key]}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-2xs focus-within:border-slate-400 sm:max-w-sm xl:w-72">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={td.search}
                  aria-label={td.search}
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="px-4 py-14 text-center">
                <Truck className="mx-auto mb-2 h-8 w-8 text-slate-400" />
                <div className="text-sm font-semibold text-slate-800">{td.empty}</div>
                <div className="mt-1 text-xs text-slate-500">{td.emptyHint}</div>
              </div>
            ) : (
              <div className="w-full overflow-x-auto lg:min-h-0 lg:flex-1 lg:overflow-auto">
                <table className="w-full text-left text-sm text-slate-800" style={{ tableLayout: 'fixed', minWidth: '980px' }}>
                  <colgroup>
                    <col style={{ width: '14%' }} />
                    <col style={{ width: '26%' }} />
                    <col style={{ width: '20%' }} />
                    <col style={{ width: '11%' }} />
                    <col style={{ width: '13%' }} />
                    <col style={{ width: '16%' }} />
                  </colgroup>
                  <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3.5 py-3">{td.colOrder}</th>
                      <th className="px-3.5 py-3">{td.colCustomer}</th>
                      <th className="px-3.5 py-3">{td.colCourier}</th>
                      <th className="px-3.5 py-3 text-right">{td.colCharged}</th>
                      <th className="px-3.5 py-3 text-right">{td.colCost}</th>
                      <th className="sticky right-0 z-20 bg-slate-50 px-3.5 py-3 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.15)]">
                        {td.colAction}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {visible.map((o) => {
                      const estimate = estimateCourierCost(courierFor(o), o);
                      const collect = cashToCollect(o);
                      return (
                        <tr key={o.id} className="group align-top transition-colors hover:bg-slate-50/80">
                          <td className="px-3.5 py-3">
                            <div className="font-mono text-xs font-semibold text-slate-900">{o.orderNumber}</div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              {new Date(o.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                            </div>
                            <div className="mt-1 text-xs text-slate-600">
                              {collect > 0 ? `COD · ${formatBDT(collect)}` : 'bKash'}
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="font-medium text-slate-900">{o.customer.fullName}</div>
                            <div className="text-xs text-slate-600">
                              {o.customer.phone} ·{' '}
                              {o.customer.deliveryZone === 'inside_dhaka' ? td.insideDhaka : td.outsideDhaka}
                            </div>
                            <div className="mt-1 whitespace-normal break-words text-xs leading-relaxed text-slate-500">
                              {o.customer.address}
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            {o.trackingNumber ? (
                              <>
                                <div className="font-medium text-slate-900">{o.courierName}</div>
                                {o.courierTrackingUrl ? (
                                  <a
                                    href={o.courierTrackingUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 break-all font-mono text-xs text-sky-700 hover:underline"
                                  >
                                    {o.trackingNumber}
                                    <ExternalLink className="h-3 w-3 shrink-0" />
                                  </a>
                                ) : (
                                  <div className="break-all font-mono text-xs text-slate-600">{o.trackingNumber}</div>
                                )}
                                <div className="mt-1 text-xs text-slate-500">{daysText(o)}</div>
                              </>
                            ) : (
                              <span className="text-xs text-slate-400">{td.notBooked}</span>
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-right tabular-nums">{formatBDT(chargedForDelivery(o))}</td>
                          <td className="px-3.5 py-3 text-right tabular-nums">
                            {typeof o.courierCost === 'number' ? (
                              <span className="font-medium text-slate-900">{formatBDT(o.courierCost)}</span>
                            ) : estimate !== undefined ? (
                              <span className="text-slate-400" title={td.estimate}>
                                ~{formatBDT(estimate)}
                                <span className="block text-[11px]">{td.estimate}</span>
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">{td.notRecorded}</span>
                            )}
                          </td>
                          <td className="sticky right-0 bg-white px-3.5 py-3 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.15)] group-hover:bg-slate-50">
                            {o.status === 'confirmed' ? (
                              <button
                                type="button"
                                onClick={() => setDispatchOrder(o)}
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 cursor-pointer"
                              >
                                <Truck className="h-3.5 w-3.5" />
                                {td.bookCourier}
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                {o.status === 'dispatched' && (
                                  <button
                                    type="button"
                                    onClick={() => onMarkDelivered(o)}
                                    className="flex-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 cursor-pointer"
                                  >
                                    {td.markDelivered}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setDispatchOrder(o)}
                                  aria-label={`${td.edit} ${o.orderNumber}`}
                                  title={td.edit}
                                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer ${
                                    o.status === 'delivered' ? 'w-full' : ''
                                  }`}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  {o.status === 'delivered' && td.edit}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {dispatchOrder && (
        <AdminDispatchModal
          key={dispatchOrder.id}
          order={dispatchOrder}
          settings={settings}
          onClose={() => setDispatchOrder(null)}
          onSave={onUpdateOrderTracking}
        />
      )}
    </div>
  );
}

/** Editable copy of the delivery settings with one Save that asks for confirmation. */
function RatesEditor({
  settings,
  onConfirm,
  onNotice,
}: {
  settings: DeliverySettings;
  onConfirm: AdminDeliveryTabProps['onConfirm'];
  onNotice: AdminDeliveryTabProps['onNotice'];
}) {
  const { t } = useI18n();
  const td = t.admin.delivery;
  const [draft, setDraft] = useState<DeliverySettings>(() => JSON.parse(JSON.stringify(settings)) as DeliverySettings);
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);

  const num = (value: string) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const setZone = (zone: DeliveryZone, patch: Partial<DeliverySettings['zones'][DeliveryZone]>) =>
    setDraft((d) => ({ ...d, zones: { ...d.zones, [zone]: { ...d.zones[zone], ...patch } } }));
  const setCourier = (index: number, patch: Partial<CourierRate>) =>
    setDraft((d) => ({ ...d, couriers: d.couriers.map((c, i) => (i === index ? { ...c, ...patch } : c)) }));
  const addCourier = () =>
    setDraft((d) => ({
      ...d,
      couriers: [
        ...d.couriers,
        { key: `custom-${Date.now()}`, name: td.newCourier, enabled: true, insideDhaka: 0, outsideDhaka: 0, codPercent: 1 },
      ],
    }));
  const removeCourier = (index: number) =>
    setDraft((d) => {
      const couriers = d.couriers.filter((_, i) => i !== index);
      const defaultCourier = couriers.some((c) => c.key === d.defaultCourier) ? d.defaultCourier : couriers[0]?.key ?? '';
      return { ...d, couriers, defaultCourier };
    });

  const describeChanges = () => {
    const changes: ConfirmRequest['changes'] = [];
    const add = (label: string, from: string | number, to: string | number) => {
      if (String(from) !== String(to)) changes.push({ label, from, to });
    };
    (['inside_dhaka', 'outside_dhaka'] as DeliveryZone[]).forEach((z) => {
      const name = z === 'inside_dhaka' ? td.insideDhaka : td.outsideDhaka;
      add(`${name} · ${td.fee}`, settings.zones[z].fee, draft.zones[z].fee);
      add(`${name} · ${td.days}`, settings.zones[z].days, draft.zones[z].days);
    });
    add(td.freeFrom, settings.freeDeliveryFrom, draft.freeDeliveryFrom);
    add(td.codFee, settings.codFee, draft.codFee);
    draft.couriers.forEach((c) => {
      const before = settings.couriers.find((b) => b.key === c.key);
      if (!before) {
        changes.push({ label: `${td.addCourier}`, to: c.name });
        return;
      }
      add(`${c.name} · ${td.courier}`, before.name, c.name);
      add(`${c.name} · ${td.inUse}`, before.enabled ? '✓' : '—', c.enabled ? '✓' : '—');
      add(`${c.name} · ${td.insideDhaka}`, before.insideDhaka, c.insideDhaka);
      add(`${c.name} · ${td.outsideDhaka}`, before.outsideDhaka, c.outsideDhaka);
      add(`${c.name} · ${td.codPercent}`, before.codPercent, c.codPercent);
    });
    settings.couriers
      .filter((b) => !draft.couriers.some((c) => c.key === b.key))
      .forEach((b) => changes.push({ label: td.remove, from: b.name, to: '—' }));
    if (settings.defaultCourier !== draft.defaultCourier) {
      const name = (key: string) => draft.couriers.find((c) => c.key === key)?.name ?? settings.couriers.find((c) => c.key === key)?.name ?? key;
      add(td.defaultCourier, name(settings.defaultCourier), name(draft.defaultCourier));
    }
    return changes;
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty) return;
    onConfirm({ title: td.confirmTitle, changes: describeChanges() }, () => {
      void deliverySettingsService.save(draft).then((ok) => onNotice(ok ? td.saved : td.savedLocal));
    });
  };

  const zones: DeliveryZone[] = ['inside_dhaka', 'outside_dhaka'];

  return (
    <form onSubmit={handleSave} className="space-y-4 lg:min-h-0 lg:flex-1 lg:overflow-auto">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
        <h2 className="text-base font-semibold text-slate-900">{td.customerPrices}</h2>
        <p className="mt-0.5 text-sm text-slate-500">{td.customerPricesHint}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {zones.map((z) => (
            <fieldset key={z} className="rounded-lg border border-slate-200 p-3.5">
              <legend className="px-1 text-sm font-medium text-slate-800">
                {z === 'inside_dhaka' ? td.insideDhaka : td.outsideDhaka}
              </legend>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-medium text-slate-600">
                  {td.fee}
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={draft.zones[z].fee}
                    onChange={(e) => setZone(z, { fee: num(e.target.value) })}
                    className={`mt-1 ${numberClass}`}
                  />
                </label>
                <label className="text-xs font-medium text-slate-600">
                  {td.days}
                  <input
                    type="text"
                    maxLength={40}
                    value={draft.zones[z].days}
                    onChange={(e) => setZone(z, { days: e.target.value })}
                    className={`mt-1 ${inputClass}`}
                  />
                </label>
              </div>
            </fieldset>
          ))}
          <label className="text-xs font-medium text-slate-600">
            {td.freeFrom}
            <input
              type="number"
              min={0}
              step={1}
              value={draft.freeDeliveryFrom}
              onChange={(e) => setDraft((d) => ({ ...d, freeDeliveryFrom: num(e.target.value) }))}
              className={`mt-1 ${numberClass}`}
            />
            <span className="mt-1 block font-normal text-slate-500">{td.freeFromHint}</span>
          </label>
          <label className="text-xs font-medium text-slate-600">
            {td.codFee}
            <input
              type="number"
              min={0}
              step={1}
              value={draft.codFee}
              onChange={(e) => setDraft((d) => ({ ...d, codFee: num(e.target.value) }))}
              className={`mt-1 ${numberClass}`}
            />
            <span className="mt-1 block font-normal text-slate-500">{td.codFeeHint}</span>
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
          <div className="max-w-2xl">
            <h2 className="text-base font-semibold text-slate-900">{td.couriers}</h2>
            <p className="mt-0.5 text-sm text-slate-500">{td.couriersHint}</p>
          </div>
          <button
            type="button"
            onClick={addCourier}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {td.addCourier}
          </button>
        </div>
        <div className="overflow-x-auto border-t border-slate-200">
          <table className="w-full text-left text-sm" style={{ minWidth: '720px' }}>
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">{td.courier}</th>
                <th className="px-3.5 py-2.5 text-center">{td.inUse}</th>
                <th className="px-3.5 py-2.5 text-center">{td.defaultCourier}</th>
                <th className="px-3.5 py-2.5">{td.insideDhaka} (৳)</th>
                <th className="px-3.5 py-2.5">{td.outsideDhaka} (৳)</th>
                <th className="px-3.5 py-2.5">{td.codPercent}</th>
                <th className="w-12 px-3.5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {draft.couriers.map((c, i) => (
                <tr key={c.key}>
                  <td className="px-3.5 py-2">
                    <input
                      type="text"
                      maxLength={50}
                      value={c.name}
                      aria-label={td.courierName}
                      onChange={(e) => setCourier(i, { name: e.target.value })}
                      className={inputClass}
                    />
                  </td>
                  <td className="px-3.5 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={c.enabled}
                      aria-label={`${c.name} ${td.inUse}`}
                      onChange={(e) => setCourier(i, { enabled: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 cursor-pointer"
                    />
                  </td>
                  <td className="px-3.5 py-2 text-center">
                    <input
                      type="radio"
                      name="default-courier"
                      checked={draft.defaultCourier === c.key}
                      disabled={!c.enabled}
                      aria-label={`${c.name} ${td.defaultCourier}`}
                      onChange={() => setDraft((d) => ({ ...d, defaultCourier: c.key }))}
                      className="h-4 w-4 cursor-pointer disabled:cursor-not-allowed"
                    />
                  </td>
                  <td className="px-3.5 py-2">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={c.insideDhaka}
                      aria-label={`${c.name} ${td.insideDhaka}`}
                      onChange={(e) => setCourier(i, { insideDhaka: num(e.target.value) })}
                      className={numberClass}
                    />
                  </td>
                  <td className="px-3.5 py-2">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={c.outsideDhaka}
                      aria-label={`${c.name} ${td.outsideDhaka}`}
                      onChange={(e) => setCourier(i, { outsideDhaka: num(e.target.value) })}
                      className={numberClass}
                    />
                  </td>
                  <td className="px-3.5 py-2">
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      value={c.codPercent}
                      aria-label={`${c.name} ${td.codPercent}`}
                      onChange={(e) => setCourier(i, { codPercent: Math.min(10, num(e.target.value)) })}
                      className={numberClass}
                    />
                  </td>
                  <td className="px-3.5 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => removeCourier(i)}
                      aria-label={`${td.remove}: ${c.name}`}
                      title={td.remove}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="sticky bottom-0 flex items-center justify-end gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
        {dirty && <span className="text-sm text-amber-700">{td.unsaved}</span>}
        <button
          type="submit"
          disabled={!dirty}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          {td.save}
        </button>
      </div>
    </form>
  );
}
