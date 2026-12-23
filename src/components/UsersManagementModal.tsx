"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2, Shield, Users, X } from "lucide-react";
import { TEAMS, type AuthUser, type PersonaRole } from "@/lib/types";
import { AvatarInitials } from "./StatusBadges";

interface UsersManagementModalProps {
  open: boolean;
  onClose: () => void;
  currentUserId: string;
  tourUsers?: AuthUser[];
  tourEmbedded?: boolean;
}

const USER_TEAM_OPTIONS = [...TEAMS, "Leadership", "Product"] as const;

export function UsersManagementModal({
  open,
  onClose,
  currentUserId,
  tourUsers,
  tourEmbedded = false,
}: UsersManagementModalProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Failed to load users.");
        return;
      }
      setUsers(data.users || []);
    } catch {
      setError("Network error while loading users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (tourUsers) {
      setUsers(tourUsers);
      setLoading(false);
      setError(null);
      return;
    }
    void loadUsers();
  }, [open, loadUsers, tourUsers]);

  useEffect(() => {
    if (!open || tourEmbedded) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, tourEmbedded]);

  async function updateUser(
    id: string,
    patch: { role?: PersonaRole; team?: string; isActive?: boolean }
  ) {
    setSavingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Could not update user.");
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === id ? data.user : u)));
    } catch {
      setError("Network error while saving user update.");
    } finally {
      setSavingId(null);
    }
  }

  if (!open) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center overflow-hidden overscroll-contain p-4"
      style={{ backgroundColor: "var(--backdrop)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="users-modal-title"
    >
      <div
        className={`animate-scale-in flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] ${
          tourEmbedded ? "max-h-[88%]" : "max-h-[calc(100vh-2rem)]"
        }`}
        style={{ boxShadow: "var(--shadow-popover)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <Users className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="users-modal-title"
                className="font-display text-base font-semibold text-[var(--text-primary)]"
              >
                Manage users &amp; roles
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Control department scope, roles, and access for @vitara.ag accounts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close users modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-5">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-bg)] px-3 py-2 text-xs text-[var(--rose-text)]">
              <AlertCircle
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Loading accounts...</span>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                const busy = savingId === u.id;
                return (
                  <div
                    key={u.id}
                    className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                      !u.isActive ? "opacity-60" : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AvatarInitials name={u.name} role={u.role} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {u.name}
                          </span>
                          {isSelf && (
                            <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-text)]">
                              You
                            </span>
                          )}
                          {!u.isActive && (
                            <span className="rounded bg-[var(--rose-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--rose-text)]">
                              Inactive
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {u.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={u.role}
                        disabled={busy}
                        aria-label={`Role for ${u.name}`}
                        onChange={(e) =>
                          void updateUser(u.id, {
                            role: e.target.value as PersonaRole,
                          })
                        }
                        className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)] disabled:opacity-60"
                      >
                        <option value="requester">Requester</option>
                        <option value="stakeholder">Stakeholder (Read-only)</option>
                        <option value="product">Product Team</option>
                      </select>

                      <select
                        value={u.team}
                        disabled={busy}
                        aria-label={`Department for ${u.name}`}
                        onChange={(e) =>
                          void updateUser(u.id, { team: e.target.value })
                        }
                        className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)] disabled:opacity-60"
                      >
                        {USER_TEAM_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={busy || isSelf}
                        title={
                          isSelf
                            ? "You cannot deactivate your own account"
                            : u.isActive
                              ? "Deactivate account"
                              : "Reactivate account"
                        }
                        onClick={() =>
                          void updateUser(u.id, { isActive: !u.isActive })
                        }
                        className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                          u.isActive
                            ? "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--rose-border)] hover:bg-[var(--rose-bg)] hover:text-[var(--rose-text)]"
                            : "border-[var(--committed-border)] bg-[var(--committed-bg)] text-[var(--committed-text)]"
                        }`}
                      >
                        {busy
                          ? "..."
                          : u.isActive
                            ? "Deactivate"
                            : "Activate"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
            <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              At least one active Product Team account must remain at all times.
              Deactivating a user signs them out immediately.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
