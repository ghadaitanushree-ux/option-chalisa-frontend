import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Loader2,
  LogIn,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  RegisteredAccountPublic,
  exportAccountsAsCsv,
  exportAccountsAsJson,
  loginWithAccount,
  registerAccount,
  triggerAccountFileDownload,
} from '../utils/authAccounts';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: 'LOGIN' | 'SIGNUP';
  onClose: () => void;
  onAuthenticated: (account: RegisteredAccountPublic) => void;
  upstoxConnected: boolean;
  isConnectingUpstox: boolean;
  onConnectUpstox: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode,
  onClose,
  onAuthenticated,
  upstoxConnected,
  isConnectingUpstox,
  onConnectUpstox,
}) => {
  const [mode, setMode] = useState<'LOGIN' | 'SIGNUP'>(initialMode);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [upstoxClientId, setUpstoxClientId] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setError(null);
    setPassword('');
    setShowPassword(false);
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      if (mode === 'SIGNUP') {
        const res = await registerAccount({
          name,
          contact,
          password,
          upstoxClientId,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onAuthenticated(res.account);
        onClose();
      } else {
        const res = await loginWithAccount({
          contact,
          password,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onAuthenticated(res.account);
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0F1623] text-slate-100 shadow-2xl">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 id="auth-modal-title" className="text-base font-bold text-white">
              {mode === 'LOGIN'
                ? 'Sign In to Option Chalisa'
                : 'Create Option Chalisa Account'}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {mode === 'LOGIN'
                ? 'Access your saved screeners, preferences & linked Upstox workflow'
                : 'Register with Email or Mobile and optional Upstox Client ID'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 border-b border-slate-800 bg-[#0B101B] p-1.5 px-5">
          <button
            type="button"
            onClick={() => {
              setMode('LOGIN');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'LOGIN'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:bg-[#162033] hover:text-slate-200'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Login</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('SIGNUP');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'SIGNUP'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:bg-[#162033] hover:text-slate-200'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Up</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5 p-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              {error}
            </div>
          )}

          {mode === 'SIGNUP' && (
            <div>
              <label
                htmlFor="auth-full-name"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400"
              >
                Full Name <span className="text-rose-400">*</span>
              </label>
              <input
                id="auth-full-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rajesh Sharma"
                autoComplete="name"
                className="h-10 w-full rounded-lg border border-slate-700 bg-[#090D16] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-contact"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400"
            >
              Email or Mobile Number <span className="text-rose-400">*</span>
            </label>
            <input
              id="auth-contact"
              type="text"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="name@example.com or 9876543210"
              autoComplete="username"
              className="h-10 w-full rounded-lg border border-slate-700 bg-[#090D16] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400"
            >
              Password <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'SIGNUP'
                    ? 'Minimum 6 characters'
                    : 'Enter your password'
                }
                autoComplete={
                  mode === 'SIGNUP' ? 'new-password' : 'current-password'
                }
                className="h-10 w-full rounded-lg border border-slate-700 bg-[#090D16] pl-3 pr-10 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-200"
              >
                {showPassword ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {mode === 'SIGNUP' && (
            <div>
              <label
                htmlFor="auth-client-id"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400"
              >
                Upstox Client ID{' '}
                <span className="font-normal lowercase text-slate-500">
                  (optional)
                </span>
              </label>
              <input
                id="auth-client-id"
                type="text"
                value={upstoxClientId}
                onChange={(e) => setUpstoxClientId(e.target.value)}
                placeholder="e.g. 6AB123 (leave blank if connecting later)"
                className="h-10 w-full rounded-lg border border-slate-700 bg-[#090D16] px-3 font-mono text-xs uppercase text-slate-100 placeholder:normal-case placeholder:font-sans placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-wait disabled:opacity-70"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : mode === 'SIGNUP' ? (
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            ) : (
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {submitting
                ? mode === 'SIGNUP'
                  ? 'Creating Account...'
                  : 'Signing In...'
                : mode === 'SIGNUP'
                ? 'Create Account & Sign In'
                : 'Sign In'}
            </span>
          </button>

          {/* Broker Session Integration */}
          <div className="border-t border-slate-800 pt-3.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>Live broker data session</span>
              {upstoxConnected ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Upstox Connected
                </span>
              ) : (
                <span>OAuth 2.0</span>
              )}
            </div>
            {!upstoxConnected && (
              <button
                type="button"
                disabled={isConnectingUpstox}
                onClick={() => {
                  onClose();
                  onConnectUpstox();
                }}
                className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#131C2E] text-xs font-semibold text-slate-200 transition-colors hover:border-blue-500/60 hover:bg-[#182236] hover:text-white disabled:opacity-60"
              >
                {isConnectingUpstox ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5 text-orange-400" />
                )}
                <span>
                  {isConnectingUpstox
                    ? 'Connecting Upstox...'
                    : 'Login / Connect with Upstox'}
                </span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

interface RegisteredAccountsModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: RegisteredAccountPublic[];
  currentAccountId?: string;
  onToggleStatus: (accountId: string) => void;
  onDeleteAccount: (accountId: string) => void;
  onOpenSignUp: () => void;
}

export const RegisteredAccountsModal: React.FC<RegisteredAccountsModalProps> = ({
  isOpen,
  onClose,
  accounts,
  currentAccountId,
  onToggleStatus,
  onDeleteAccount,
  onOpenSignUp,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>(
    'ALL'
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const stats = useMemo(() => {
    const active = accounts.filter((a) => a.status === 'ACTIVE').length;
    const inactive = accounts.length - active;
    const withClientId = accounts.filter((a) => Boolean(a.upstoxClientId)).length;
    return { total: accounts.length, active, inactive, withClientId };
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (statusFilter !== 'ALL' && acc.status !== statusFilter) return false;
      if (!q) return true;
      return (
        acc.name.toLowerCase().includes(q) ||
        acc.contact.toLowerCase().includes(q) ||
        (acc.upstoxClientId || '').toLowerCase().includes(q)
      );
    });
  }, [accounts, query, statusFilter]);

  if (!isOpen) return null;

  const formatDate = (iso: string): string => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleDownloadCsv = () => {
    const target = filteredAccounts.length > 0 ? filteredAccounts : accounts;
    const csv = exportAccountsAsCsv(target);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerAccountFileDownload(
      `option-chalisa-accounts-${stamp}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
  };

  const handleDownloadJson = () => {
    const target = filteredAccounts.length > 0 ? filteredAccounts : accounts;
    const json = exportAccountsAsJson(target);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerAccountFileDownload(
      `option-chalisa-accounts-${stamp}.json`,
      json,
      'application/json;charset=utf-8;'
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="accounts-directory-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-xl border border-slate-700 bg-[#0F1623] text-slate-100 shadow-2xl">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-blue-500/40 bg-blue-600/15 text-blue-400">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="accounts-directory-title"
                className="text-base font-bold text-white"
              >
                Registered Accounts Directory
              </h2>
              <p className="text-[11px] text-slate-400">
                Admin &amp; owner roster of registered traders · Search, filter status, or export CSV/JSON
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSignUp();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Account</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={accounts.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#131C2E] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadJson}
              disabled={accounts.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#131C2E] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              <FileJson className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Registered Accounts Directory"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary Strip & Filter Controls */}
        <div className="flex flex-col gap-3 border-b border-slate-800 bg-[#0B101B] px-5 py-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
            <div>
              <span className="text-slate-400">Total: </span>
              <span className="font-bold text-white">{stats.total}</span>
            </div>
            <div>
              <span className="text-slate-400">Active: </span>
              <span className="font-bold text-emerald-400">{stats.active}</span>
            </div>
            <div>
              <span className="text-slate-400">Inactive: </span>
              <span className="font-bold text-rose-400">{stats.inactive}</span>
            </div>
            <div>
              <span className="text-slate-400">Upstox IDs: </span>
              <span className="font-bold text-blue-400">{stats.withClientId}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, email, mobile, client ID..."
                aria-label="Search registered accounts"
                className="h-8 w-64 rounded-lg border border-slate-700 bg-[#090D16] pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-lg border border-slate-700 bg-[#090D16] p-0.5">
              {(
                [
                  ['ALL', 'All'],
                  ['ACTIVE', 'Active'],
                  ['INACTIVE', 'Inactive'],
                ] as const
              ).map(([filterKey, label]) => (
                <button
                  key={filterKey}
                  type="button"
                  onClick={() => setStatusFilter(filterKey)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    statusFilter === filterKey
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table Content */}
        <div className="flex-1 overflow-auto">
          {filteredAccounts.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <ShieldCheck className="h-8 w-8 text-slate-600" aria-hidden="true" />
              <div className="mt-2 text-sm font-semibold text-slate-200">
                {accounts.length === 0
                  ? 'No registered accounts yet'
                  : 'No accounts match your search or status filter'}
              </div>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                {accounts.length === 0
                  ? 'Create an account via Sign Up and it will automatically appear here for tracking and CSV/JSON export.'
                  : 'Try clearing the search query or switching to All status.'}
              </p>
              {accounts.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSignUp();
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Create First Account</span>
                </button>
              )}
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#0B101B] text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <tr className="border-b border-slate-800">
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-3 py-2.5">Email / Mobile</th>
                  <th className="px-3 py-2.5">Upstox Client ID</th>
                  <th className="px-3 py-2.5">Joined Date</th>
                  <th className="px-3 py-2.5">Active Status</th>
                  <th className="px-4 py-2.5 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredAccounts.map((acc) => {
                  const isCurrent = acc.id === currentAccountId;
                  const isActive = acc.status === 'ACTIVE';
                  return (
                    <tr key={acc.id} className="hover:bg-[#131C2E]">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-100">
                            {acc.name}
                          </span>
                          {isCurrent && (
                            <span className="rounded bg-blue-600/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
                              Signed In
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-mono text-slate-200">{acc.contact}</div>
                        <div className="text-[10px] text-slate-500">
                          {acc.contactType === 'EMAIL' ? 'Email' : 'Mobile'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-300">
                        {acc.upstoxClientId || '—'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-slate-400">
                        {formatDate(acc.joinedAt)}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onToggleStatus(acc.id)}
                          title="Toggle account Active / Inactive status"
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                            isActive
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                              : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${
                              isActive ? 'bg-emerald-400' : 'bg-rose-400'
                            }`}
                          />
                          <span>{isActive ? 'Active' : 'Inactive'}</span>
                        </button>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteAccount(acc.id)}
                          aria-label={`Remove ${acc.name}`}
                          title="Remove account from registered list"
                          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#090D16] px-2 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:border-rose-500/50 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Remove</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer note */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-5 py-2.5 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>
              Exports include Name, Email/Mobile, Client ID, Joined Date, and Active Status (credentials excluded).
            </span>
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            Showing {filteredAccounts.length} of {accounts.length}
          </span>
        </div>
      </div>
    </div>
  );
};
