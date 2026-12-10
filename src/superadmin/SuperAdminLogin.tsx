import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, AlertCircle, ArrowRight } from 'lucide-react';
import { superadminApi } from './superadminApi.ts';
import type { PlatformSessionRecord } from '../types/models.ts';

interface SuperAdminLoginProps {
  platformName: string;
  onAuthenticated: (session: PlatformSessionRecord) => void;
}

export function SuperAdminLogin({ platformName, onAuthenticated }: SuperAdminLoginProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await superadminApi.login(username.trim(), password);
      onAuthenticated(res.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FBF8] text-[#0B0B0D] flex flex-col items-center justify-center px-4 py-12 relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-60"
        style={{ background: 'radial-gradient(ellipse 60% 50% at 50% 0%, rgba(56, 161, 219, 0.16), transparent)' }}
        aria-hidden="true"
      />
      <main className="w-full max-w-md space-y-6 relative z-10">
        <div className="text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-xl bg-[#EBF3F5] border border-[#53727D]/45 flex items-center justify-center text-[#192F60] shadow-sm">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0B0B0D]">
            {platformName || 'ZedTwo'} Super Admin
          </h1>
          <p className="text-xs uppercase tracking-widest text-[#155E8A] font-semibold">
            Isolated Platform Control Plane
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="zt-card-elevated rounded-2xl p-7 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-[#0B0B0D]">Platform Operator Sign In</h2>
            <p className="text-xs text-[#53727D] mt-1">
              Manage multi-tenant billing, payments, access enforcement, subscription tiers, and global defaults.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-[#B91C1C]/40 bg-[#FEE2E2] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="sa-username" className="block text-xs font-medium text-[#1E293B] mb-1.5">Username</label>
              <input
                id="sa-username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="zt-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sa-password" className="block text-xs font-medium text-[#1E293B] mb-1.5">Password</label>
              <div className="relative">
                <input
                  id="sa-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter administrator password"
                  className="zt-input w-full px-3.5 py-2.5 pr-10 text-sm"
                />
                <Lock className="h-4 w-4 text-[#53727D] absolute right-3 top-3 pointer-events-none" aria-hidden="true" />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="zt-btn-primary w-full py-2.5 px-4 text-sm flex items-center justify-center gap-2"
          >
            {loading ? (
              <span>Authenticating...</span>
            ) : (
              <>
                <span>Sign in to Control Plane</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        <p className="text-center text-[11px] text-[#53727D]">
          Dedicated platform domain &bull; Tenant SSO sessions are rejected on this origin
        </p>
      </main>
    </div>
  );
}
