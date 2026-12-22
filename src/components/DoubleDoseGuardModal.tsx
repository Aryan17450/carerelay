"use client";

import { useState } from "react";
import { ShieldAlert, Clock, UserCheck, AlertTriangle, X } from "lucide-react";
import type { LogDoseRpcResult } from "@/lib/types";
import { formatDateTime, formatRelativeTime, formatSlotTime } from "@/lib/format";

interface DoubleDoseGuardModalProps {
  guardResult: LogDoseRpcResult | null;
  onClose: () => void;
  onConfirmOverride?: (reason: string) => Promise<void>;
}

export function DoubleDoseGuardModal({
  guardResult,
  onClose,
  onConfirmOverride,
}: DoubleDoseGuardModalProps) {
  const [showOverride, setShowOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!guardResult || guardResult.ok) return null;

  const isSlotDuplicate = guardResult.guard_type === "slot_already_logged";
  const isIntervalAlert = guardResult.guard_type === "interval_too_soon";
  const existing = guardResult.existing_log;

  async function handleOverrideSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!onConfirmOverride || overrideReason.trim().length < 5) return;
    setSubmitting(true);
    try {
      await onConfirmOverride(overrideReason.trim());
      setOverrideReason("");
      setShowOverride(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="double-dose-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border-2 border-rose-200 bg-white shadow-2xl">
        {/* Top Safety Banner */}
        <div className="flex items-start justify-between gap-3 bg-rose-600 px-6 py-5 text-white">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-xl bg-white/15 p-2.5">
              <ShieldAlert className="h-6 w-6 text-white" />
            </div>
            <div>
              <span className="inline-flex items-center rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold tracking-wide uppercase">
                {isSlotDuplicate
                  ? "Layer 1 • Atomic Slot Lock"
                  : `Layer 2 • ${guardResult.min_interval_hours}h Safety Window`}
              </span>
              <h2
                id="double-dose-title"
                className="mt-1.5 text-xl font-bold tracking-tight"
              >
                Double-Dose Guard Blocked This Entry
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close safety alert"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-6 py-5">
          <p className="text-base leading-relaxed text-stone-700">
            <span className="font-semibold text-stone-900">
              {guardResult.medication_name} ({guardResult.dosage})
            </span>{" "}
            was{" "}
            {isSlotDuplicate
              ? "already logged for this scheduled slot."
              : `already given within its ${guardResult.min_interval_hours}-hour minimum safe interval.`}
          </p>

          {existing && (
            <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-900">
                  <UserCheck className="h-4 w-4 text-rose-600" />
                  Given by {existing.logged_by_name}
                </span>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-rose-700 border border-rose-200 tabular-nums">
                  {formatRelativeTime(existing.logged_at)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-stone-500" />
                  Logged: {formatDateTime(existing.logged_at)}
                </span>
                <span>Scheduled slot: {formatSlotTime(existing.slot_time)}</span>
              </div>
              {existing.notes && (
                <p className="rounded-lg bg-white/80 px-3 py-2 text-sm text-stone-700 border border-rose-100">
                  &ldquo;{existing.notes}&rdquo;
                </p>
              )}
            </div>
          )}

          <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs leading-relaxed text-stone-600">
            <strong className="text-stone-800">Enforced in PostgreSQL:</strong>{" "}
            CareRelay locks this medication row (`FOR UPDATE`) and checks both
            scheduled slot uniqueness and the safety interval inside the database
            so two rotating family members cannot accidentally double-dose.
          </div>

          {isIntervalAlert && onConfirmOverride && (
            <div className="pt-1">
              {!showOverride ? (
                <button
                  type="button"
                  onClick={() => setShowOverride(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 underline underline-offset-4 hover:text-rose-700"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Doctor explicitly instructed an early dose? Override with reason
                </button>
              ) : (
                <form
                  onSubmit={handleOverrideSubmit}
                  className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4"
                >
                  <label className="block text-xs font-semibold text-amber-900">
                    Document doctor/clinical instruction for early override
                    (required):
                  </label>
                  <input
                    type="text"
                    required
                    minLength={5}
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="e.g., Dr. Rao approved half-dose after high evening reading"
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowOverride(false)}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-amber-100"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || overrideReason.trim().length < 5}
                      className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      {submitting ? "Logging..." : "Confirm Clinical Override"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-stone-100 bg-stone-50/70 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 transition-colors"
          >
            Got It — Keep Patient Safe
          </button>
        </div>
      </div>
    </div>
  );
}
