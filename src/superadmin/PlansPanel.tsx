import { useState, type FormEvent } from 'react';
import { Check, Edit3, Eye, EyeOff, Layers, Plus, Trash2, X } from 'lucide-react';
import { superadminApi } from './superadminApi.ts';
import { formatMvr } from '../utils/currency.ts';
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
      <div className="flex items-center justify-between bg-[#121722] border border-slate-800 rounded-xl p-4">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Layers className="h-4 w-4 text-blue-400" />
            Subscription Tiers & Pricing Catalog
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Create public self-serve checkout plans or private custom enterprise SKUs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDraft(emptyDraft())}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          New Subscription Model
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {plans.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-800 bg-[#121722] p-5 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">{p.name}</h3>
                  <p className="text-xs text-slate-400">{p.tagline}</p>
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    p.isPublic
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {p.isPublic ? 'Public Checkout' : 'Private SKU'}
                </span>
              </div>

              <div className="flex items-baseline gap-2 border-y border-slate-800/80 py-3">
                <span className="text-2xl font-bold text-white">
                  {formatMvr(p.pricePerSeatMonthly)}
                </span>
                <span className="text-xs text-slate-400">/ user / month</span>
                {p.annualDiscountPercent > 0 && (
                  <span className="ml-auto text-[11px] font-semibold text-blue-400">
                    -{p.annualDiscountPercent}% annual
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-300">{p.description}</div>

              <div className="grid grid-cols-2 gap-2 text-[11px] bg-[#0b0e14] border border-slate-800 rounded-lg p-2.5">
                <div>
                  <span className="text-slate-500">Seats Range:</span>{' '}
                  <span className="text-slate-200 font-medium">
                    {p.minSeats} &ndash; {p.maxSeats}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Trial:</span>{' '}
                  <span className="text-slate-200 font-medium">{p.trialDays} days</span>
                </div>
              </div>

              <ul className="space-y-1.5 text-xs text-slate-300">
                {p.features.map((feat, idx) => (
                  <li key={`${p.id}-f-${idx}`} className="flex items-start gap-1.5">
                    <Check className="h-3.5 w-3.5 text-blue-400 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-white cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void togglePublic(p)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#0b0e14] hover:bg-slate-800 px-2.5 py-1.5 text-[11px] text-slate-300 cursor-pointer"
                >
                  {p.isPublic ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {p.isPublic ? 'Hide' : 'Publish'}
                </button>
              </div>
              {confirmDeleteId === p.id ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleDelete(p.id)}
                    className="rounded-md bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-400"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(p.id)}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2 py-1.5 text-[11px] text-rose-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Plan Modal */}
      {draft && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#121722] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                {draft.id ? 'Edit Subscription Plan' : 'Create Subscription Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Plan Name</label>
                <input
                  required
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Enterprise Platinum"
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Tagline</label>
                <input
                  value={draft.tagline}
                  onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                  placeholder="For multi-region orgs"
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Description</label>
                <input
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Monthly Price / Seat (MVR)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={draft.pricePerSeatMonthly}
                  onChange={(e) =>
                    setDraft({ ...draft, pricePerSeatMonthly: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Annual Discount (%)</label>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={draft.annualDiscountPercent}
                  onChange={(e) =>
                    setDraft({ ...draft, annualDiscountPercent: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Minimum Seats</label>
                <input
                  type="number"
                  min={1}
                  value={draft.minSeats}
                  onChange={(e) => setDraft({ ...draft, minSeats: Number(e.target.value) || 1 })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Maximum Seats</label>
                <input
                  type="number"
                  min={1}
                  value={draft.maxSeats}
                  onChange={(e) => setDraft({ ...draft, maxSeats: Number(e.target.value) || 1 })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Default Trial Days</label>
                <input
                  type="number"
                  min={0}
                  value={draft.trialDays}
                  onChange={(e) => setDraft({ ...draft, trialDays: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.isPublic}
                    onChange={(e) => setDraft({ ...draft, isPublic: e.target.checked })}
                    className="accent-blue-600"
                  />
                  Visible in self-serve checkout
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Features (one per line)</label>
                <textarea
                  rows={4}
                  value={draft.featuresText}
                  onChange={(e) => setDraft({ ...draft, featuresText: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white"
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
