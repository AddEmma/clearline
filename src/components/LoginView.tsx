"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Info,
  Moon,
  Play,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";

type DemoTeamOption = "Ops" | "Logistics" | "Finance" | "BD" | "HR" | "Product";

const DEMO_PM_ACCOUNTS = [
  { name: "Benjamina", email: "benjamina@vitara.ag" },
  { name: "Emmanuel", email: "emmanuel@vitara.ag" },
] as const;

const QUICK_DEMO_NAMES: Array<{
  name: string;
  email?: string;
  team: DemoTeamOption;
  role?: "requester" | "stakeholder" | "product";
}> = [
  { name: "Rashida", team: "Ops" },
  { name: "David Osei", team: "Ops", role: "stakeholder" },
  { name: "Michael Kyei", team: "Logistics" },
  { name: "Senyo Dordzi", team: "Finance" },
  { name: "Ama Mensah", team: "BD" },
  { name: "Maame Yaa", team: "HR" },
  { name: "Benjamina", email: "benjamina@vitara.ag", team: "Product", role: "product" },
  { name: "Emmanuel", email: "emmanuel@vitara.ag", team: "Product", role: "product" },
];

const DEMO_TEAMS: Array<{
  value: DemoTeamOption;
  label: string;
  description: string;
  badge?: string;
}> = [
  { value: "Ops", label: "Ops", description: "Operations requester" },
  { value: "Logistics", label: "Logistics", description: "Logistics requester" },
  { value: "Finance", label: "Finance", description: "Finance requester" },
  { value: "BD", label: "BD", description: "Business Development" },
  { value: "HR", label: "HR", description: "People, payroll & HR ops" },
  {
    value: "Product",
    label: "Product Team",
    description: "Cross-team view, reviews, dev stages & releases",
    badge: "PM",
  },
];

interface LoginViewProps {
  googleOAuthEnabled: boolean;
  allowedDomain: string;
  initialError?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  google_not_configured:
    "Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local and restart the dev server.",
  google_cancelled: "Google Sign-In was cancelled. Click below to try again.",
  oauth_state_mismatch: "Security check failed. Please try signing in again.",
  google_token_failed: "Could not complete Google Sign-In. Please retry.",
  google_profile_failed: "Could not read your Google profile. Please retry.",
  org_domain_only: "Only @vitara.ag Google accounts are allowed to sign in.",
  account_disabled:
    "This account has been deactivated. Contact the Product Team.",
  google_failed: "Google Sign-In failed unexpectedly. Please retry.",
};

export function LoginView({
  googleOAuthEnabled,
  allowedDomain,
  initialError,
}: LoginViewProps) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoName, setDemoName] = useState("");
  const [demoEmail, setDemoEmail] = useState("");
  const [demoTeam, setDemoTeam] = useState<DemoTeamOption>("Ops");
  const [demoRole, setDemoRole] = useState<"requester" | "stakeholder">("requester");
  const [demoTeamTouched, setDemoTeamTouched] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const error = initialError
    ? ERROR_MESSAGES[initialError] || "Sign-in failed. Please try again."
    : null;

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (current === "light" || current === "dark") {
      setTheme(current);
    }
  }, []);

  useEffect(() => {
    if (!demoOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDemoOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [demoOpen]);

  async function handleStartDemo(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = demoName.trim();
    if (trimmed.length < 2) {
      setDemoError("Please enter a name (at least 2 characters).");
      return;
    }
    const trimmedEmail = demoEmail.trim();
    if (demoTeam === "Product" && !trimmedEmail) {
      setDemoError(
        "Please enter an approved PM email (benjamina@vitara.ag or emmanuel@vitara.ag)."
      );
      return;
    }
    setDemoError(null);
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          ...(demoTeam === "Product" ? { email: trimmedEmail } : {}),
          team: demoTeam,
          role: demoTeam === "Product" ? "product" : demoRole,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDemoError(data?.error || "Could not start demo session.");
        return;
      }
      window.location.assign("/");
    } catch {
      setDemoError("Network error. Please try again.");
    } finally {
      setDemoLoading(false);
    }
  }

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("vi-theme", next);
    } catch {
      // ignore storage errors
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
      {/* Theme Toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={
          theme === "light" ? "Switch to dark mode" : "Switch to light mode"
        }
        title={
          theme === "light" ? "Switch to dark mode" : "Switch to light mode"
        }
        className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
      >
        {theme === "light" ? (
          <Moon className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
        ) : (
          <Sun className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
        )}
      </button>

      <div className="w-full max-w-[420px] space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <BrandLogo size={44} className="shadow-sm" />
          <h1 className="mt-3.5 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Clearline
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Product Ops Request Tracker
          </p>
          <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-text)]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            <span>@{allowedDomain} organization only</span>
          </span>
        </div>

        {/* Google Sign-In Card */}
        <div
          className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
          style={{ boxShadow: "var(--shadow-popover)" }}
        >
          <div className="text-center">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Sign in with Google
            </h2>
            <p className="mt-1 text-xs leading-[18px] text-[var(--text-secondary)]">
              Use your <strong>@{allowedDomain}</strong> Google Workspace account
              to access Clearline.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-bg)] px-3 py-2.5 text-xs leading-[18px] text-[var(--rose-text)]"
            >
              <AlertCircle
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          )}

          {/* Primary Google SSO Button */}
          <div className="mt-5">
            {googleOAuthEnabled ? (
              <a
                href="/api/auth/google"
                className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-primary)] shadow-xs transition-all hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
              >
                <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Continue with Google</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="flex h-11 w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm font-semibold text-[var(--text-muted)]"
              >
                <svg className="h-4.5 w-4.5 shrink-0 opacity-60" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            )}
          </div>

          {/* Demo Mode Button */}
          <div className="mt-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border-hairline)]" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              or
            </span>
            <div className="h-px flex-1 bg-[var(--border-hairline)]" />
          </div>

          <button
            type="button"
            onClick={() => {
              setDemoError(null);
              setDemoOpen(true);
            }}
            className="mt-3 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
          >
            <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            <span>Demo</span>
          </button>

          {/* 3-Step Flow */}
          <ol className="mt-5 space-y-2.5 border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--text-secondary)]">
            <li className="flex items-center gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] font-mono text-[10px] font-semibold text-[var(--accent-text)]">
                1
              </span>
              <span>Click <strong>Continue with Google</strong></span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] font-mono text-[10px] font-semibold text-[var(--accent-text)]">
                2
              </span>
              <span>Choose your <strong>@{allowedDomain}</strong> email account</span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] font-mono text-[10px] font-semibold text-[var(--accent-text)]">
                3
              </span>
              <span>Select your department (Ops, Logistics, Finance, BD, or HR)</span>
            </li>
          </ol>

          {/* Setup Guide (shown only when Google OAuth keys aren't set yet) */}
          {!googleOAuthEnabled && (
            <div className="mt-5 rounded-xl border border-[var(--amber-border)] bg-[var(--amber-bg)] p-3.5 text-xs leading-[18px] text-[var(--text-primary)]">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--amber-text)]">
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Google OAuth setup required</span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Create an OAuth 2.0 Web Client in Google Cloud Console, set this
                redirect URI, and add the keys to{" "}
                <code className="font-mono text-[11px]">.env.local</code>:
              </p>
              <div className="mt-2 space-y-1 rounded-lg border border-[var(--amber-border)] bg-[var(--bg-surface)] px-2.5 py-2 font-mono text-[10px] leading-[15px] text-[var(--text-primary)] break-all">
                <div>GOOGLE_CLIENT_ID=...</div>
                <div>GOOGLE_CLIENT_SECRET=...</div>
                <div className="text-[var(--text-muted)]">
                  Redirect: http://localhost:3000/api/auth/google/callback
                </div>
              </div>
              <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">
                Restart <code className="font-mono">npm run dev</code> after saving{" "}
                <code className="font-mono">.env.local</code>.
              </p>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-[var(--text-muted)]">
          External accounts outside @{allowedDomain} are blocked automatically.
        </p>
      </div>

      {/* Demo Mode Picker Modal */}
      {demoOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-contain p-4"
          style={{ backgroundColor: "var(--backdrop)" }}
          onClick={() => setDemoOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-modal-title"
        >
          <div
            className="animate-scale-in flex max-h-[calc(100vh-2rem)] w-full max-w-[440px] flex-col overflow-hidden rounded-2xl border"
            style={{
              backgroundColor: "var(--bg-surface-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4">
              <div>
                <h2
                  id="demo-modal-title"
                  className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  Demo Mode
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Select a name and department to test Clearline right away.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDemoOpen(false)}
                aria-label="Close demo dialog"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleStartDemo}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
                {demoError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-bg)] px-3 py-2 text-xs text-[var(--rose-text)]"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{demoError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="demo-name"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Name
                  </label>
                  <input
                    id="demo-name"
                    type="text"
                    maxLength={60}
                    autoFocus
                    value={demoName}
                    onChange={(e) => {
                      setDemoName(e.target.value);
                      if (demoError) setDemoError(null);
                    }}
                    placeholder="Enter a name (e.g. Ama Mensah)"
                    className="h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--accent)]"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_DEMO_NAMES.map((preset) => {
                      const active = demoName.trim() === preset.name;
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            setDemoName(preset.name);
                            if (preset.team === "Product") {
                              setDemoTeam("Product");
                              setDemoTeamTouched(true);
                              setDemoEmail(preset.email ?? "");
                            } else {
                              if (!demoTeamTouched) {
                                setDemoTeam(preset.team);
                              }
                              setDemoRole(
                                preset.role === "stakeholder"
                                  ? "stakeholder"
                                  : "requester"
                              );
                            }
                            if (demoError) setDemoError(null);
                          }}
                          className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Department
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {DEMO_TEAMS.map((item) => {
                      const selected = demoTeam === item.value;
                      const isProduct = item.value === "Product";
                      return (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => {
                            setDemoTeam(item.value);
                            setDemoTeamTouched(true);
                          }}
                          className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                            isProduct ? "col-span-2" : ""
                          } ${
                            selected
                              ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs font-semibold ${
                                selected
                                  ? "text-[var(--accent-text)]"
                                  : "text-[var(--text-primary)]"
                              }`}
                            >
                              {item.label}
                            </span>
                            {item.badge && (
                              <span className="rounded-md border border-[var(--accent-border)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-text)]">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-[15px] text-[var(--text-muted)]">
                            {item.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {demoTeam === "Product" && (
                  <div>
                    <label
                      htmlFor="demo-pm-email"
                      className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      PM Email
                    </label>
                    <input
                      id="demo-pm-email"
                      type="email"
                      value={demoEmail}
                      onChange={(e) => {
                        setDemoEmail(e.target.value);
                        if (demoError) setDemoError(null);
                      }}
                      placeholder="benjamina@vitara.ag or emmanuel@vitara.ag"
                      className="h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--accent)]"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {DEMO_PM_ACCOUNTS.map((pm) => {
                        const active =
                          demoEmail.trim().toLowerCase() === pm.email;
                        return (
                          <button
                            key={pm.email}
                            type="button"
                            onClick={() => {
                              setDemoEmail(pm.email);
                              const trimmedName = demoName.trim();
                              if (
                                !trimmedName ||
                                DEMO_PM_ACCOUNTS.some(
                                  (other) => other.name === trimmedName
                                )
                              ) {
                                setDemoName(pm.name);
                              }
                              if (demoError) setDemoError(null);
                            }}
                            className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              active
                                ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {pm.email}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {demoTeam !== "Product" && (
                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                      Role
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          {
                            id: "requester" as const,
                            label: "Department Requester",
                            desc: "Submit & withdraw own requests",
                          },
                          {
                            id: "stakeholder" as const,
                            label: "Stakeholder / Lead",
                            desc: "Read-only department visibility",
                          },
                        ] as const
                      ).map((r) => {
                        const selected = demoRole === r.id;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setDemoRole(r.id)}
                            className={`cursor-pointer rounded-xl border p-2.5 text-left transition-colors ${
                              selected
                                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                            }`}
                          >
                            <div
                              className={`text-xs font-semibold ${
                                selected
                                  ? "text-[var(--accent-text)]"
                                  : "text-[var(--text-primary)]"
                              }`}
                            >
                              {r.label}
                            </div>
                            <p className="mt-0.5 text-[10px] leading-[14px] text-[var(--text-muted)]">
                              {r.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => setDemoOpen(false)}
                  className="h-9 cursor-pointer rounded-lg border border-[var(--border-hairline)] px-4 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={demoLoading || demoName.trim().length < 2}
                  className="h-9 cursor-pointer rounded-lg bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-fg)] transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {demoLoading ? "Starting..." : "Start Demo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
