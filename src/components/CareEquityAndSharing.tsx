"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Scale,
  FileHeart,
  Copy,
  Check,
  ExternalLink,
  Ban,
  Users,
  Plus,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import type {
  CareCircle,
  CareEquityRow,
  ClinicianShareToken,
} from "@/lib/types";
import { formatDateTime } from "@/lib/format";

interface CareEquityAndSharingProps {
  circle: CareCircle;
  equityRows: CareEquityRow[];
  shareTokens: ClinicianShareToken[];
  nowMs: number;
  onCreateShareToken: (label: string, hoursValid: number) => Promise<void>;
  onRevokeShareToken: (tokenId: number) => Promise<void>;
}

export function CareEquityAndSharing({
  circle,
  equityRows,
  shareTokens,
  nowMs,
  onCreateShareToken,
  onRevokeShareToken,
}: CareEquityAndSharingProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [label, setLabel] = useState("Doctor Visit Summary");
  const [hoursValid, setHoursValid] = useState("168");
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<number | null>(null);

  const totalHoursAll = equityRows.reduce(
    (sum, r) => sum + Number(r.total_hours || 0),
    0
  );

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  }

  async function handleGenerateLink(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await onCreateShareToken(
        label.trim() || "Doctor Visit Summary",
        Number(hoursValid) || 168
      );
      setLabel("Doctor Visit Summary");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: number) {
    setRevokingId(id);
    try {
      await onRevokeShareToken(id);
    } finally {
      setRevokingId(null);
    }
  }

  const origin =
    typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="space-y-6">
      {/* One-Tap Clinician Snapshot Manager */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <FileHeart className="h-5 w-5 text-teal-700" />
              Zero-Login Doctor Visit Summary
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Share a read-only, print-ready 14-day adherence &amp; vitals link
              for clinic appointments. Served via a scoped PostgreSQL RPC —
              revoke anytime.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 border border-teal-200 shrink-0">
            <ShieldCheck className="h-3.5 w-3.5" /> Scoped RPC
          </span>
        </div>

        <form
          onSubmit={handleGenerateLink}
          className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-3.5 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Dr. Rao Follow-Up"
              className="sm:col-span-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-teal-600 focus:outline-none"
            />
            <select
              value={hoursValid}
              onChange={(e) => setHoursValid(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900"
            >
              <option value="24">Valid 24 hours</option>
              <option value="168">Valid 7 days</option>
              <option value="336">Valid 14 days</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Generate New Doctor Snapshot Link
          </button>
        </form>

        <div className="space-y-2.5">
          {shareTokens.length === 0 ? (
            <p className="text-xs text-stone-500 text-center py-2">
              No clinician links generated yet.
            </p>
          ) : (
            shareTokens.map((tok) => {
              const expired = new Date(tok.expires_at).getTime() <= nowMs;
              const inactive = tok.is_revoked || expired;
              const fullUrl = `${origin}/snapshot/${tok.token}`;

              return (
                <div
                  key={tok.id}
                  className={`rounded-xl border p-3.5 space-y-2 ${
                    inactive
                      ? "border-stone-200 bg-stone-50 opacity-75"
                      : "border-teal-200 bg-teal-50/35"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-stone-900">
                        {tok.label}
                      </p>
                      <p className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                        {tok.is_revoked
                          ? "Revoked by family"
                          : expired
                          ? "Expired"
                          : `Expires ${formatDateTime(tok.expires_at)}`}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        inactive
                          ? "bg-stone-200 text-stone-600"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {tok.is_revoked
                        ? "Revoked"
                        : expired
                        ? "Expired"
                        : "Active"}
                    </span>
                  </div>

                  {!inactive && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Link
                        href={`/snapshot/${tok.token}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        Open Doctor View
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => copyText(`tok-${tok.id}`, fullUrl)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                      >
                        {copiedId === `tok-${tok.id}` ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy URL
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={revokingId === tok.id}
                        onClick={() => handleRevoke(tok.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        {revokingId === tok.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Ban className="h-3 w-3" />
                        )}
                        Revoke
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Care Equity Ledger (14-Day Fairness Meter) */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <Scale className="h-5 w-5 text-teal-700" />
            14-Day Care Equity Ledger
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Computed live via PostgreSQL{" "}
            <code className="font-mono text-[11px] text-teal-800">
              care_equity_summary
            </code>{" "}
            view (<code className="font-mono text-[11px]">security_invoker</code>
            ) so families spot caregiver burnout early.
          </p>
        </div>

        {equityRows.length === 0 ? (
          <p className="text-xs text-stone-500">
            Log shift handoffs and doses to see family contribution balance
            here.
          </p>
        ) : (
          <div className="space-y-3">
            {equityRows.map((row) => {
              const hrs = Number(row.total_hours || 0);
              const pct =
                totalHoursAll > 0 ? Math.round((hrs / totalHoursAll) * 100) : 0;

              return (
                <div key={row.caregiver_name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-stone-800">
                      {row.caregiver_name}
                    </span>
                    <span className="text-stone-600 tabular-nums">
                      <strong>{hrs.toFixed(1)}h</strong> ({row.shift_count}{" "}
                      shifts) • {row.doses_logged} doses
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all duration-500"
                      style={{ width: `${Math.max(8, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Family Invite Code Card */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
          <Users className="h-4 w-4 text-teal-700" />
          Invite a Sibling or Relative
        </h2>
        <p className="text-xs text-stone-600 leading-relaxed">
          Share this private invite code with another family member. Once they
          create an account and enter it, PostgreSQL RLS grants them shared
          access to <strong>{circle.patient_name}</strong>&rsquo;s circle.
        </p>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-[#FAF9F6] px-4 py-2.5">
          <span className="font-mono text-base font-extrabold tracking-widest text-teal-800">
            {circle.invite_code}
          </span>
          <button
            type="button"
            onClick={() => copyText("invite-code", circle.invite_code)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            {copiedId === "invite-code" ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy Code
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
