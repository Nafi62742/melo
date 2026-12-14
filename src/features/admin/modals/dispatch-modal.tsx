'use client';

/**
 * "Book courier" popup shared by the Orders and Delivery pages: courier, tracking ID, delivery time,
 * and what the courier actually charged (prefilled with an estimate from the Delivery rates).
 */

import React, { useState } from 'react';
import { Truck, X } from 'lucide-react';
import { Order, OrderTrackingUpdate } from '@/core/models/order.model';
import { DeliverySettings } from '@/core/models/delivery.model';
import { buildCourierTrackingUrl } from '@/core/utils/tracking.util';
import { cashToCollect, estimateCourierCost } from '@/core/utils/delivery.util';
import { formatBDT } from '@/core/utils/currency.util';
import { useI18n } from '@/core/i18n/i18n.context';

const OTHER = 'other';

interface DispatchModalProps {
  order: Order;
  settings: DeliverySettings;
  onClose: () => void;
  onSave: (orderId: string, update: OrderTrackingUpdate) => void;
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/10';
const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-600';

/** Mount with `key={order.id}` so each order starts from its own saved values. */
export function AdminDispatchModal({ order, settings, onClose, onSave }: DispatchModalProps) {
  const { t } = useI18n();
  const td = t.admin.delivery;
  const couriers = settings.couriers.filter(
    (c) => c.enabled || c.name.toLowerCase() === (order.courierName || '').toLowerCase()
  );
  const saved = couriers.find((c) => c.name.toLowerCase() === (order.courierName || '').toLowerCase());

  const [courierKey, setCourierKey] = useState<string>(
    saved?.key ?? (order.courierName ? OTHER : couriers.find((c) => c.key === settings.defaultCourier)?.key ?? couriers[0]?.key ?? OTHER)
  );
  const [customName, setCustomName] = useState(saved || !order.courierName ? '' : order.courierName);
  const [trackingCode, setTrackingCode] = useState(order.trackingNumber || '');
  const [deliveryTime, setDeliveryTime] = useState(
    order.estimatedDelivery || settings.zones[order.customer.deliveryZone].days
  );
  const courier = couriers.find((c) => c.key === courierKey);
  const estimate = estimateCourierCost(courier, order);
  const [costText, setCostText] = useState(
    order.courierCost !== undefined ? String(order.courierCost) : estimate !== undefined ? String(estimate) : ''
  );
  const [costTouched, setCostTouched] = useState(order.courierCost !== undefined);
  const [markDispatched, setMarkDispatched] = useState(order.status !== 'dispatched' && order.status !== 'delivered');
  const showDispatchToggle = order.status !== 'dispatched' && order.status !== 'delivered';

  const pickCourier = (key: string) => {
    setCourierKey(key);
    // Keep a typed bill; otherwise follow the newly picked courier's estimate.
    if (!costTouched) {
      const next = estimateCourierCost(couriers.find((c) => c.key === key), order);
      setCostText(next !== undefined ? String(next) : '');
    }
  };

  const cost = costText.trim() === '' ? undefined : Number(costText);
  const costValid = cost === undefined || (Number.isInteger(cost) && cost >= 0 && cost <= 100000);
  const courierName = courierKey === OTHER ? customName.trim() : courier?.name || '';
  const canSave = Boolean(trackingCode.trim()) && Boolean(courierName) && costValid;
  const collect = cashToCollect(order);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onSave(order.id, {
      trackingNumber: trackingCode.trim(),
      courierName,
      courierTrackingUrl: buildCourierTrackingUrl(courierKey === OTHER ? courierName : courierKey, trackingCode) || undefined,
      estimatedDelivery: deliveryTime.trim() || undefined,
      courierCost: cost,
      status: showDispatchToggle && markDispatched ? 'dispatched' : undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispatch-title"
    >
      <form
        onSubmit={handleSave}
        className="relative w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h3 id="dispatch-title" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Truck className="h-4 w-4 text-slate-600" />
            {td.modalTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={td.cancel}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5">
          <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm">
            <div className="font-mono font-semibold text-slate-900">{order.orderNumber}</div>
            <div className="mt-0.5 text-xs text-slate-600">
              {order.customer.fullName} · {order.customer.phone} ·{' '}
              {order.customer.deliveryZone === 'inside_dhaka' ? td.insideDhaka : td.outsideDhaka}
            </div>
            <div className="mt-1 text-xs font-medium text-slate-700">
              {collect > 0 ? td.cashToCollect.replace('{amount}', formatBDT(collect)) : td.prepaid}
            </div>
          </div>

          <fieldset>
            <legend className={labelClass}>{td.courier}</legend>
            <div className="grid grid-cols-2 gap-2">
              {[...couriers.map((c) => ({ key: c.key, name: c.name })), { key: OTHER, name: td.otherCourier }].map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => pickCourier(c.key)}
                  aria-pressed={courierKey === c.key}
                  className={`rounded-lg border px-3 py-2 text-left text-sm font-medium transition cursor-pointer ${
                    courierKey === c.key
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </fieldset>

          {courierKey === OTHER && (
            <div>
              <label htmlFor="dispatch-courier-name" className={labelClass}>
                {td.courierName}
              </label>
              <input
                id="dispatch-courier-name"
                type="text"
                value={customName}
                maxLength={50}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={t.admin.misc.courierPlaceholder}
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label htmlFor="dispatch-tracking" className={labelClass}>
              {td.trackingCode} *
            </label>
            <input
              id="dispatch-tracking"
              type="text"
              value={trackingCode}
              maxLength={40}
              onChange={(e) => setTrackingCode(e.target.value)}
              placeholder="e.g. 177626922"
              className={`${inputClass} font-mono`}
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dispatch-time" className={labelClass}>
                {td.deliveryTime}
              </label>
              <input
                id="dispatch-time"
                type="text"
                value={deliveryTime}
                maxLength={40}
                onChange={(e) => setDeliveryTime(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="dispatch-cost" className={labelClass}>
                {td.courierCost}
              </label>
              <input
                id="dispatch-cost"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={costText}
                onChange={(e) => {
                  setCostText(e.target.value);
                  setCostTouched(true);
                }}
                className={`${inputClass} tabular-nums ${costValid ? '' : 'border-rose-400'}`}
              />
            </div>
          </div>
          <p className="-mt-2 text-xs leading-relaxed text-slate-500">
            {estimate !== undefined ? td.costHint.replace('{amount}', formatBDT(estimate)) : td.costNoRate}
          </p>

          {showDispatchToggle && (
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={markDispatched}
                onChange={(e) => setMarkDispatched(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              {td.markDispatched}
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
          >
            {td.cancel}
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {td.saveTracking}
          </button>
        </div>
      </form>
    </div>
  );
}
