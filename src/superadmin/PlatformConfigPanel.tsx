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
        className="zt-card p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C2D5DC] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[#0B0B0D] flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-[#192F60]" aria-hidden="true" />
              Global Platform Policies &amp; Onboarding Defaults
            </h3>
            <p className="text-xs text-[#53727D] mt-0.5">
              Enforced across all tenant workers and self-serve M365 sign-ups &bull; Billing Currency:{' '}
              <span className="text-[#155E8A] font-semibold">{formSettings.billingCurrency} (Maldivian Rufiyaa)</span>
            </p>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="zt-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {savingSettings ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label htmlFor="pc-platform-name" className="block text-[#53727D] mb-1">Platform Brand Name</label>
            <input
              id="pc-platform-name"
              name="platformName"
              value={formSettings.platformName}
              onChange={(e) => setFormSettings({ ...formSettings, platformName: e.target.value })}
              className="zt-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="pc-support-email" className="block text-[#53727D] mb-1">Support Email</label>
            <input
              id="pc-support-email"
              name="supportEmail"
              value={formSettings.supportEmail}
              onChange={(e) => setFormSettings({ ...formSettings, supportEmail: e.target.value })}
              className="zt-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="pc-max-seats" className="block text-[#53727D] mb-1">Self-Serve Max Seats Cap</label>
            <input
              id="pc-max-seats"
              name="maxSeatsPerOrg"
              type="number"
              min={1}
              value={formSettings.maxSeatsPerOrg}
              onChange={(e) =>
                setFormSettings({ ...formSettings, maxSeatsPerOrg: Number(e.target.value) || 1 })
              }
              className="zt-input w-full px-3 py-2 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="pc-trial-days" className="block text-[#53727D] mb-1">Default Trial Length (Days)</label>
            <input
              id="pc-trial-days"
              name="defaultTrialDays"
              type="number"
              min={0}
              value={formSettings.defaultTrialDays}
              onChange={(e) =>
                setFormSettings({ ...formSettings, defaultTrialDays: Number(e.target.value) || 0 })
              }
              className="zt-input w-full px-3 py-2 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="pc-trial-seats" className="block text-[#53727D] mb-1">Default Trial Seats</label>
            <input
              id="pc-trial-seats"
              name="defaultTrialSeats"
              type="number"
              min={1}
              value={formSettings.defaultTrialSeats}
              onChange={(e) =>
                setFormSettings({
                  ...formSettings,
                  defaultTrialSeats: Number(e.target.value) || 1,
                })
              }
              className="zt-input w-full px-3 py-2 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="pc-banner" className="block text-[#53727D] mb-1">Maintenance Banner (optional)</label>
            <input
              id="pc-banner"
              name="maintenanceBanner"
              value={formSettings.maintenanceBanner}
              onChange={(e) =>
                setFormSettings({ ...formSettings, maintenanceBanner: e.target.value })
              }
              placeholder="Leave empty when nominal"
              className="zt-input w-full px-3 py-2"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
          <label className="flex items-start gap-2.5 rounded-lg border border-[#C2D5DC] bg-[#F8FBF8] p-3 cursor-pointer hover:border-[#53727D] transition-colors">
            <input
              id="pc-allow-signup"
              name="allowSelfServeSignup"
              type="checkbox"
              checked={formSettings.allowSelfServeSignup}
              onChange={(e) =>
                setFormSettings({ ...formSettings, allowSelfServeSignup: e.target.checked })
              }
              className="accent-[#192F60] mt-0.5"
            />
            <div>
              <div className="font-medium text-[#0B0B0D]">Allow Self-Serve Sign-ups</div>
              <div className="text-[11px] text-[#53727D]">
                When disabled, <code className="font-mono text-[#155E8A]">/api/billing/signup-intent</code> returns 403.
              </div>
            </div>
          </label>
          <label className="flex items-start gap-2.5 rounded-lg border border-[#C2D5DC] bg-[#F8FBF8] p-3 cursor-pointer hover:border-[#53727D] transition-colors">
            <input
              id="pc-auto-block"
              name="enforceBlockOnExpired"
              type="checkbox"
              checked={formSettings.enforceBlockOnExpired}
              onChange={(e) =>
                setFormSettings({ ...formSettings, enforceBlockOnExpired: e.target.checked })
              }
              className="accent-[#192F60] mt-0.5"
            />
            <div>
              <div className="font-medium text-[#0B0B0D]">Auto-Block Expired / Canceled</div>
              <div className="text-[11px] text-[#53727D]">
                Suspends API and Outlook Add-in signature delivery on expiry.
              </div>
            </div>
          </label>
          <label className="flex items-start gap-2.5 rounded-lg border border-[#C2D5DC] bg-[#F8FBF8] p-3 cursor-pointer hover:border-[#53727D] transition-colors">
            <input
              id="pc-card-checkout"
              name="stripeEnabled"
              type="checkbox"
              checked={formSettings.stripeEnabled}
              onChange={(e) => setFormSettings({ ...formSettings, stripeEnabled: e.target.checked })}
              className="accent-[#192F60] mt-0.5"
            />
            <div>
              <div className="font-medium text-[#0B0B0D]">Enable Card Checkout</div>
              <div className="text-[11px] text-[#53727D]">
                Allow online card billing alongside invoice settlement.
              </div>
            </div>
          </label>
        </div>
      </form>

      {/* Platform Admins + Password */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 zt-card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#0B0B0D] flex items-center gap-2 tabular-nums">
            <Users className="h-4 w-4 text-[#192F60]" aria-hidden="true" />
            Platform Super Administrators ({admins.length})
          </h3>

          <div className="space-y-2">
            {admins.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-lg border border-[#C2D5DC] bg-[#F8FBF8] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#0B0B0D] flex items-center gap-2">
                    {a.displayName}
                    <span className="font-mono text-[11px] text-[#155E8A]">@{a.username}</span>
                    {a.id === currentAdmin.adminId && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#38A1DB]/15 border border-[#38A1DB] text-[#192F60] whitespace-nowrap">
                        You
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#53727D]">
                    {a.role} &bull; {a.email}
                  </div>
                </div>
                {a.id !== currentAdmin.adminId && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteAdmin(a.id)}
                    aria-label={`Remove admin ${a.username}`}
                    className="rounded-md border border-[#B91C1C]/40 bg-[#FEE2E2] hover:bg-[#FECACA] px-2.5 py-1 text-[11px] text-[#991B1B] cursor-pointer transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddAdmin}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-3 border-t border-[#C2D5DC] text-xs"
          >
            <input
              id="pc-new-admin-username"
              name="newAdminUsername"
              aria-label="New admin username"
              autoComplete="username"
              required
              placeholder="Username"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="zt-input px-2.5 py-2"
            />
            <input
              id="pc-new-admin-password"
              name="newAdminPassword"
              aria-label="New admin password"
              autoComplete="new-password"
              required
              type="password"
              placeholder="Password (min 4)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="zt-input px-2.5 py-2"
            />
            <input
              id="pc-new-admin-display"
              name="newAdminDisplayName"
              aria-label="New admin display name"
              autoComplete="name"
              placeholder="Display name"
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              className="zt-input px-2.5 py-2"
            />
            <select
              id="pc-new-admin-role"
              name="newAdminRole"
              aria-label="New admin role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as PlatformAdminRecord['role'])}
              className="zt-input px-2.5 py-2"
            >
              <option value="Super Admin">Super Admin</option>
              <option value="Billing Operator">Billing Operator</option>
              <option value="Platform Support">Platform Support</option>
            </select>
            <button
              type="submit"
              disabled={addingAdmin}
              className="zt-btn-primary inline-flex items-center justify-center gap-1 px-3 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Admin
            </button>
          </form>
        </div>

        {/* Change Password */}
        <form
          onSubmit={handleChangePassword}
          className="zt-card p-5 space-y-3 text-xs"
        >
          <h3 className="text-sm font-semibold text-[#0B0B0D] flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#192F60]" aria-hidden="true" />
            Rotate Your Password
          </h3>
          <div>
            <label htmlFor="pc-current-pw" className="block text-[#53727D] mb-1">Current Password</label>
            <input
              id="pc-current-pw"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="zt-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="pc-next-pw" className="block text-[#53727D] mb-1">New Password (min 4 chars)</label>
            <input
              id="pc-next-pw"
              name="nextPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={4}
              value={nextPassword}
              onChange={(e) => setNextPassword(e.target.value)}
              className="zt-input w-full px-3 py-2"
            />
          </div>
          <button
            type="submit"
            disabled={changingPw}
            className="zt-btn-secondary w-full py-2 text-xs"
          >
            {changingPw ? 'Updating...' : 'Update Super Admin Password'}
          </button>
        </form>
      </div>

      {/* Active Tenant SSO Sessions & Add-in Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="zt-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#0B0B0D] tabular-nums">
            Active Tenant M365 SSO Sessions ({activeSessions.length})
          </h3>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {activeSessions.length === 0 ? (
              <div className="text-xs text-[#53727D] py-6 text-center">
                No active tenant user sessions.
              </div>
            ) : (
              activeSessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-[#C2D5DC] bg-[#F8FBF8] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-[#0B0B0D]">{s.userEmail}</div>
                    <div className="text-[11px] text-[#53727D]">
                      {s.tenantId} &bull; {s.role}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRevokeSession(s.id)}
                    className="inline-flex items-center gap-1 rounded border border-[#B91C1C]/40 bg-[#FEE2E2] hover:bg-[#FECACA] px-2.5 py-1 text-[11px] text-[#991B1B] cursor-pointer transition-colors"
                  >
                    <LogOut className="h-3 w-3" aria-hidden="true" />
                    Revoke
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="zt-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#0B0B0D] flex items-center gap-2 tabular-nums">
            <Activity className="h-4 w-4 text-[#192F60]" aria-hidden="true" />
            Recent Outlook Add-in Telemetry ({telemetry.length})
          </h3>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {telemetry.length === 0 ? (
              <div className="text-xs text-[#53727D] py-6 text-center">
                No telemetry events recorded.
              </div>
            ) : (
              telemetry.slice(0, 20).map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-[#C2D5DC] bg-[#F8FBF8] px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold font-mono text-[#155E8A]">{ev.stage}</span>
                    <span className="text-[10px] text-[#53727D] tabular-nums">
                      {ev.platform ? `${ev.platform} • ` : ''}
                      {new Date(ev.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#1E293B] truncate mt-0.5">{ev.detail}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
