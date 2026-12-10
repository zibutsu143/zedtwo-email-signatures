import { useState, type FormEvent } from 'react';
import { Check, Edit3, Eye, EyeOff, Layers, Plus, Trash2, X } from 'lucide-react';
import { superadminApi } from './superadminApi.ts';
import { formatMvr, formatSeatRange } from '../utils/currency.ts';
import type { SubscriptionPlan } from '../types/models.ts';

interface PlansPanelProps {
  plans: SubscriptionPlan[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

interface PlanDraft {
  id?: string;
  name: string;
  tagline: string;
  description: string;
  pricePerSeatMonthly: number;
  annualDiscountPercent: number;
  minSeats: number;
  maxSeats: number;
  trialDays: number;
  featuresText: string;
  isPublic: boolean;
}

function emptyDraft(): PlanDraft {
  return {
    name: '',
    tagline: '',
    description: '',
    pricePerSeatMonthly: 35.0,
    annualDiscountPercent: 20,
    minSeats: 5,
    maxSeats: 1000,
    trialDays: 14,
    featuresText: 'Microsoft 365 SSO\nCloud & Client Signatures\nCentralized Analytics',
    isPublic: true,
  };
}

export function PlansPanel({ plans, onRefresh, onToast }: PlansPanelProps) {
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  function openEdit(plan: SubscriptionPlan) {
    setDraft({
      id: plan.id,
      name: plan.name,
      tagline: plan.tagline,
      description: plan.description,
      pricePerSeatMonthly: plan.pricePerSeatMonthly,
      annualDiscountPercent: plan.annualDiscountPercent,
      minSeats: plan.minSeats,
      maxSeats: plan.maxSeats,
      trialDays: plan.trialDays,
      featuresText: plan.features.join('\n'),
      isPublic: plan.isPublic,
    });
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const payload: Partial<SubscriptionPlan> = {
        name: draft.name.trim(),
        tagline: draft.tagline.trim(),
        description: draft.description.trim(),
        pricePerSeatMonthly: Number(draft.pricePerSeatMonthly) || 0,
        annualDiscountPercent: Number(draft.annualDiscountPercent) || 0,
        minSeats: Number(draft.minSeats) || 1,
        maxSeats: Number(draft.maxSeats) || 1000,
        trialDays: Number(draft.trialDays) || 0,
        features: draft.featuresText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        isPublic: draft.isPublic,
      };
      if (draft.id) {
        await superadminApi.updatePlan(draft.id, payload);
        onToast('success', `Subscription plan "${payload.name}" updated.`);
      } else {
        await superadminApi.createPlan(payload);
        onToast('success', `Subscription plan "${payload.name}" created.`);
      }
      setDraft(null);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save subscription plan');
    } finally {
      setSaving(false);
    }
  }

  async function togglePublic(plan: SubscriptionPlan) {
    try {
      await superadminApi.updatePlan(plan.id, { isPublic: !plan.isPublic });
      onToast('success', `"${plan.name}" is now ${plan.isPublic ? 'private/hidden' : 'public'}.`);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to toggle visibility');
    }
  }

  async function handleDelete(planId: string) {
    try {
      await superadminApi.deletePlan(planId);
      setConfirmDeleteId(null);
      onToast('success', 'Subscription plan deleted.');
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete plan');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 zt-card p-4">
        <div>
          <h2 className="text-sm font-semibold text-[#0B0B0D] flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#192F60]" aria-hidden="true" />
            Subscription Tiers &amp; Pricing Catalog
          </h2>
          <p className="text-xs text-[#53727D] mt-0.5">
            Create public self-serve checkout plans or private custom enterprise SKUs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDraft(emptyDraft())}
          className="zt-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Subscription Model
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {plans.map((p) => (
          <div
            key={p.id}
            className="zt-card p-5 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#0B0B0D] truncate">{p.name}</h3>
                  <p className="text-xs text-[#53727D]">{p.tagline}</p>
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                    p.isPublic
                      ? 'bg-[#DCFCE7] border-[#15803D]/40 text-[#166534]'
                      : 'bg-[#F8FBF8] border-[#C2D5DC] text-[#53727D]'
                  }`}
                >
                  {p.isPublic ? 'Public Checkout' : 'Private SKU'}
                </span>
              </div>

              <div className="flex items-baseline gap-2 border-y border-[#C2D5DC] py-3">
                <span className="text-2xl font-bold text-[#0B0B0D] tabular-nums">
                  {formatMvr(p.pricePerSeatMonthly)}
                </span>
                <span className="text-xs text-[#53727D]">/ user / month</span>
                {p.annualDiscountPercent > 0 && (
                  <span className="ml-auto text-[11px] font-semibold text-[#155E8A] tabular-nums whitespace-nowrap">
                    -{p.annualDiscountPercent}% annual
                  </span>
                )}
              </div>

              <div className="text-xs text-[#1E293B] leading-relaxed">{p.description}</div>

              <div className="grid grid-cols-2 gap-2 text-[11px] bg-[#F8FBF8] border border-[#C2D5DC] rounded-lg p-2.5 tabular-nums">
                <div>
                  <span className="text-[#53727D]">Seats Range:</span>{' '}
                  <span className="text-[#0B0B0D] font-medium">
                    {formatSeatRange(p.minSeats, p.maxSeats, false)}
                  </span>
                </div>
                <div>
                  <span className="text-[#53727D]">Trial:</span>{' '}
                  <span className="text-[#0B0B0D] font-medium">{p.trialDays} days</span>
                </div>
              </div>

              <ul className="space-y-1.5 text-xs text-[#1E293B]">
                {p.features.map((feat, idx) => (
                  <li key={`${p.id}-f-${idx}`} className="flex items-start gap-1.5">
                    <Check className="h-3.5 w-3.5 text-[#155E8A] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#C2D5DC]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="zt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px]"
                >
                  <Edit3 className="h-3.5 w-3.5 text-[#192F60]" aria-hidden="true" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void togglePublic(p)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#53727D]/55 bg-[#FFFFFF] hover:bg-[#EBF3F5] px-2.5 py-1.5 text-[11px] text-[#1E293B] cursor-pointer transition-colors"
                >
                  {p.isPublic ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                  {p.isPublic ? 'Hide' : 'Publish'}
                </button>
              </div>
              {confirmDeleteId === p.id ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleDelete(p.id)}
                    className="rounded-md bg-[#B91C1C] hover:bg-[#991B1B] px-2 py-1 text-[11px] font-bold text-[#F8FBF8] cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="zt-btn-secondary px-2 py-1 text-[11px]"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(p.id)}
                  aria-label={`Delete ${p.name}`}
                  className="inline-flex items-center gap-1 rounded-md border border-[#B91C1C]/40 bg-[#FEE2E2] hover:bg-[#FECACA] px-2 py-1.5 text-[11px] text-[#991B1B] cursor-pointer transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Plan Modal */}
      {draft && (
        <div className="fixed inset-0 z-50 bg-[#0B0B0D]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="zt-card-elevated w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#C2D5DC] pb-3">
              <h3 className="text-base font-semibold text-[#0B0B0D]">
                {draft.id ? 'Edit Subscription Plan' : 'Create Subscription Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="text-[#53727D] hover:text-[#0B0B0D] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="pl-name" className="block text-[#53727D] mb-1">Plan Name</label>
                <input
                  id="pl-name"
                  name="planName"
                  required
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Enterprise Platinum"
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="pl-tagline" className="block text-[#53727D] mb-1">Tagline</label>
                <input
                  id="pl-tagline"
                  name="planTagline"
                  value={draft.tagline}
                  onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                  placeholder="For multi-region orgs"
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="pl-description" className="block text-[#53727D] mb-1">Description</label>
                <input
                  id="pl-description"
                  name="planDescription"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="zt-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="pl-price" className="block text-[#53727D] mb-1">Monthly Price / Seat (MVR)</label>
                <input
                  id="pl-price"
                  name="pricePerSeatMonthly"
                  type="number"
                  step="0.01"
                  min={0}
                  value={draft.pricePerSeatMonthly}
                  onChange={(e) =>
                    setDraft({ ...draft, pricePerSeatMonthly: Number(e.target.value) || 0 })
                  }
                  className="zt-input w-full px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pl-discount" className="block text-[#53727D] mb-1">Annual Discount (%)</label>
                <input
                  id="pl-discount"
                  name="annualDiscountPercent"
                  type="number"
                  min={0}
                  max={80}
                  value={draft.annualDiscountPercent}
                  onChange={(e) =>
                    setDraft({ ...draft, annualDiscountPercent: Number(e.target.value) || 0 })
                  }
                  className="zt-input w-full px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pl-min-seats" className="block text-[#53727D] mb-1">Minimum Seats</label>
                <input
                  id="pl-min-seats"
                  name="minSeats"
                  type="number"
                  min={1}
                  value={draft.minSeats}
                  onChange={(e) => setDraft({ ...draft, minSeats: Number(e.target.value) || 1 })}
                  className="zt-input w-full px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pl-max-seats" className="block text-[#53727D] mb-1">Maximum Seats</label>
                <input
                  id="pl-max-seats"
                  name="maxSeats"
                  type="number"
                  min={1}
                  value={draft.maxSeats}
                  onChange={(e) => setDraft({ ...draft, maxSeats: Number(e.target.value) || 1 })}
                  className="zt-input w-full px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pl-trial-days" className="block text-[#53727D] mb-1">Default Trial Days</label>
                <input
                  id="pl-trial-days"
                  name="trialDays"
                  type="number"
                  min={0}
                  value={draft.trialDays}
                  onChange={(e) => setDraft({ ...draft, trialDays: Number(e.target.value) || 0 })}
                  className="zt-input w-full px-3 py-2 tabular-nums"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-[#1E293B] cursor-pointer">
                  <input
                    id="pl-public"
                    name="isPublic"
                    type="checkbox"
                    checked={draft.isPublic}
                    onChange={(e) => setDraft({ ...draft, isPublic: e.target.checked })}
                    className="accent-[#192F60]"
                  />
                  Visible in self-serve checkout
                </label>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="pl-features" className="block text-[#53727D] mb-1">Features (one per line)</label>
                <textarea
                  id="pl-features"
                  name="featuresText"
                  rows={4}
                  value={draft.featuresText}
                  onChange={(e) => setDraft({ ...draft, featuresText: e.target.value })}
                  className="zt-input w-full px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="zt-btn-secondary px-3.5 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="zt-btn-primary px-4 py-2 text-xs"
              >
                {saving ? 'Saving...' : draft.id ? 'Update Plan' : 'Create Plan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
