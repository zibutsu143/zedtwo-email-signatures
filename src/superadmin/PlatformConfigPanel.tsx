import { useState, type FormEvent } from 'react';
import { Activity, KeyRound, LogOut, Plus, Save, Settings2, Trash2, Users } from 'lucide-react';
import { superadminApi } from './superadminApi.ts';
import type {
  AddinTelemetryEvent,
  AuthSessionRecord,
  PlatformAdminPublic,
  PlatformAdminRecord,
  PlatformSessionRecord,
  PlatformSettings,
} from '../types/models.ts';

interface PlatformConfigPanelProps {
  currentAdmin: PlatformSessionRecord;
  settings: PlatformSettings;
  activeSessions: AuthSessionRecord[];
  telemetry: AddinTelemetryEvent[];
  admins: PlatformAdminPublic[];
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function PlatformConfigPanel({
  currentAdmin,
  settings,
  activeSessions,
  telemetry,
  admins,
  onRefresh,
  onToast,
}: PlatformConfigPanelProps) {
  const [formSettings, setFormSettings] = useState<PlatformSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);

  // Add platform operator
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<PlatformAdminRecord['role']>('Super Admin');
  const [addingAdmin, setAddingAdmin] = useState(false);

  // Change password
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await superadminApi.updateSettings({
        platformName: formSettings.platformName,
        supportEmail: formSettings.supportEmail,
        defaultTrialDays: Number(formSettings.defaultTrialDays) || 14,
        defaultTrialSeats: Number(formSettings.defaultTrialSeats) || 10,
        maxSeatsPerOrg: Number(formSettings.maxSeatsPerOrg) || 5000,
        allowSelfServeSignup: formSettings.allowSelfServeSignup,
        enforceBlockOnExpired: formSettings.enforceBlockOnExpired,
        stripeEnabled: formSettings.stripeEnabled,
        maintenanceBanner: formSettings.maintenanceBanner,
      });
      onToast('success', 'Global platform settings saved.');
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save platform settings');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    try {
      await superadminApi.revokeUserSession(sessionId);
      onToast('success', `Revoked tenant SSO session ${sessionId}.`);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to revoke session');
    }
  }

  async function handleAddAdmin(e: FormEvent) {
    e.preventDefault();
    setAddingAdmin(true);
    try {
      await superadminApi.createAdmin({
        username: newUsername.trim(),
        password: newPassword,
        displayName: newDisplayName.trim() || undefined,
        email: newEmail.trim() || undefined,
        role: newRole,
      });
      setNewUsername('');
      setNewPassword('');
      setNewDisplayName('');
      setNewEmail('');
      onToast('success', 'Platform administrator account created.');
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create operator');
    } finally {
      setAddingAdmin(false);
    }
  }

  async function handleDeleteAdmin(id: string) {
    try {
      await superadminApi.deleteAdmin(id);
      onToast('success', 'Platform administrator removed.');
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to remove operator');
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setChangingPw(true);
    try {
      await superadminApi.changePassword(currentPassword, nextPassword);
      setCurrentPassword('');
      setNextPassword('');
      onToast('success', 'Password updated successfully.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to change password');
    } finally {
      setChangingPw(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Global Platform Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl border border-slate-800 bg-[#121722] p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-blue-400" />
              Global Platform Policies & Onboarding Defaults
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Enforced across all tenant workers and self-serve M365 sign-ups &bull; Billing Currency:{' '}
              <span className="text-blue-300 font-semibold">{formSettings.billingCurrency} (Maldivian Rufiyaa)</span>
            </p>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            {savingSettings ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">Platform Brand Name</label>
            <input
              value={formSettings.platformName}
              onChange={(e) => setFormSettings({ ...formSettings, platformName: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Support Email</label>
            <input
              value={formSettings.supportEmail}
              onChange={(e) => setFormSettings({ ...formSettings, supportEmail: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Self-Serve Max Seats Cap</label>
            <input
              type="number"
              min={1}
              value={formSettings.maxSeatsPerOrg}
              onChange={(e) =>
                setFormSettings({ ...formSettings, maxSeatsPerOrg: Number(e.target.value) || 1 })
              }
              className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Default Trial Length (Days)</label>
            <input
              type="number"
              min={0}
              value={formSettings.defaultTrialDays}
              onChange={(e) =>
                setFormSettings({ ...formSettings, defaultTrialDays: Number(e.target.value) || 0 })
              }
              className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Default Trial Seats</label>
            <input
              type="number"
              min={1}
              value={formSettings.defaultTrialSeats}
              onChange={(e) =>
                setFormSettings({
                  ...formSettings,
                  defaultTrialSeats: Number(e.target.value) || 1,
                })
              }
              className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Maintenance Banner (optional)</label>
            <input
              value={formSettings.maintenanceBanner}
              onChange={(e) =>
                setFormSettings({ ...formSettings, maintenanceBanner: e.target.value })
              }
              placeholder="Leave empty when nominal"
              className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
          <label className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-[#0b0e14] p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={formSettings.allowSelfServeSignup}
              onChange={(e) =>
                setFormSettings({ ...formSettings, allowSelfServeSignup: e.target.checked })
              }
              className="accent-blue-600 mt-0.5"
            />
            <div>
              <div className="font-medium text-slate-200">Allow Self-Serve Sign-ups</div>
              <div className="text-[11px] text-slate-500">
                When disabled, `/api/billing/signup-intent` returns 403.
              </div>
            </div>
          </label>
          <label className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-[#0b0e14] p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={formSettings.enforceBlockOnExpired}
              onChange={(e) =>
                setFormSettings({ ...formSettings, enforceBlockOnExpired: e.target.checked })
              }
              className="accent-blue-600 mt-0.5"
            />
            <div>
              <div className="font-medium text-slate-200">Auto-Block Expired / Canceled</div>
              <div className="text-[11px] text-slate-500">
                Suspends API and Outlook Add-in signature delivery on expiry.
              </div>
            </div>
          </label>
          <label className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-[#0b0e14] p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={formSettings.stripeEnabled}
              onChange={(e) => setFormSettings({ ...formSettings, stripeEnabled: e.target.checked })}
              className="accent-blue-600 mt-0.5"
            />
            <div>
              <div className="font-medium text-slate-200">Enable Card Checkout</div>
              <div className="text-[11px] text-slate-500">
                Allow online card billing alongside invoice settlement.
              </div>
            </div>
          </label>
        </div>
      </form>

      {/* Platform Admins + Password */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-[#121722] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-400" />
            Platform Super Administrators ({admins.length})
          </h3>

          <div className="space-y-2">
            {admins.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0e14] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-semibold text-white flex items-center gap-2">
                    {a.displayName}
                    <span className="font-mono text-[11px] text-blue-400">@{a.username}</span>
                    {a.id === currentAdmin.adminId && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300">
                        You
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {a.role} &bull; {a.email}
                  </div>
                </div>
                {a.id !== currentAdmin.adminId && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteAdmin(a.id)}
                    className="rounded-md border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddAdmin}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-3 border-t border-slate-800 text-xs"
          >
            <input
              required
              placeholder="Username"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#0b0e14] px-2.5 py-2 text-white"
            />
            <input
              required
              type="password"
              placeholder="Password (min 4)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#0b0e14] px-2.5 py-2 text-white"
            />
            <input
              placeholder="Display name"
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#0b0e14] px-2.5 py-2 text-white"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as PlatformAdminRecord['role'])}
              className="rounded-lg border border-slate-700 bg-[#0b0e14] px-2.5 py-2 text-white"
            >
              <option value="Super Admin">Super Admin</option>
              <option value="Billing Operator">Billing Operator</option>
              <option value="Platform Support">Platform Support</option>
            </select>
            <button
              type="submit"
              disabled={addingAdmin}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-2 font-semibold text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Admin
            </button>
          </form>
        </div>

        {/* Change Password */}
        <form
          onSubmit={handleChangePassword}
          className="rounded-xl border border-slate-800 bg-[#121722] p-5 space-y-3 text-xs"
        >
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-400" />
            Rotate Your Password
          </h3>
          <div>
            <label className="block text-slate-400 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">New Password (min 4 chars)</label>
            <input
              type="password"
              required
              minLength={4}
              value={nextPassword}
              onChange={(e) => setNextPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#0b0e14] px-3 py-2 text-white"
            />
          </div>
          <button
            type="submit"
            disabled={changingPw}
            className="w-full rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 py-2 font-semibold text-white cursor-pointer"
          >
            {changingPw ? 'Updating...' : 'Update Super Admin Password'}
          </button>
        </form>
      </div>

      {/* Active Tenant SSO Sessions & Add-in Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#121722] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">
            Active Tenant M365 SSO Sessions ({activeSessions.length})
          </h3>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {activeSessions.length === 0 ? (
              <div className="text-xs text-slate-500 py-6 text-center">
                No active tenant user sessions.
              </div>
            ) : (
              activeSessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0e14] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-white">{s.userEmail}</div>
                    <div className="text-[11px] text-slate-400">
                      {s.tenantId} &bull; {s.role}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRevokeSession(s.id)}
                    className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] text-rose-300 cursor-pointer"
                  >
                    <LogOut className="h-3 w-3" />
                    Revoke
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#121722] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-400" />
            Recent Outlook Add-in Telemetry ({telemetry.length})
          </h3>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {telemetry.length === 0 ? (
              <div className="text-xs text-slate-500 py-6 text-center">
                No telemetry events recorded.
              </div>
            ) : (
              telemetry.slice(0, 20).map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-slate-800 bg-[#0b0e14] px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-blue-300">{ev.stage}</span>
                    <span className="text-[10px] text-slate-500">
                      {ev.platform} &bull; {new Date(ev.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{ev.detail}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
