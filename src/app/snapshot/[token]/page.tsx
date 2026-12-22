"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  HeartHandshake,
  Printer,
  ShieldCheck,
  ShieldOff,
  Pill,
  Activity,
  ClipboardList,
  AlertTriangle,
  Clock,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { getBackendClient } from "@/lib/amplify-client";
import type { ClinicianSnapshotPayload } from "@/lib/types";
import { formatDateTime, formatSlotTime } from "@/lib/format";

export default function ClinicianSnapshotPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";

  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<ClinicianSnapshotPayload | null>(
    null
  );
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const backend = getBackendClient();
        const { data, error } = await backend.rpc("get_clinician_snapshot", {
          p_token: token,
        });
        if (!active) return;
        if (error) {
          setFetchError("Could not load this clinician summary right now.");
          return;
        }
        setSnapshot(data as ClinicianSnapshotPayload);
      } catch {
        if (active) {
          setFetchError("Unable to reach CareRelay backend.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-stone-600">
        <Loader2 className="h-7 w-7 animate-spin text-teal-700" />
        <p className="text-sm font-medium">
          Loading read-only clinician snapshot...
        </p>
      </div>
    );
  }

  if (fetchError || !snapshot || !snapshot.valid) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#FAF9F6]">
        <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
            <ShieldOff className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-stone-900">
            Clinician Link Unavailable
          </h1>
          <p className="text-sm leading-relaxed text-stone-600">
            {fetchError ||
              snapshot?.reason ||
              "This read-only summary link is invalid, expired, or was revoked by the family."}
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Return to CareRelay
          </Link>
        </div>
      </div>
    );
  }

  const adherence = snapshot.adherence_14d;

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-12">
      {/* Top Action Bar (hidden when printing) */}
      <div className="no-print sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 sm:px-6 py-3">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
              <HeartHandshake className="h-4 w-4" />
            </div>
            <span className="text-sm font-extrabold text-stone-900">
              CareRelay • Read-Only Clinician View
            </span>
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-800"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Printable Clinical Brief */}
      <main className="mx-auto max-w-4xl px-4 sm:px-6 pt-6 space-y-6">
        {/* Patient Header */}
        <section className="print-card rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-0.5 text-xs font-semibold text-teal-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                {snapshot.label || "Doctor Visit Summary"}
              </div>
              <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-stone-900">
                {snapshot.patient_name}
              </h1>
              {snapshot.patient_notes && (
                <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-sm text-stone-800">
                  <strong>Family Care Notes &amp; Allergies:</strong>{" "}
                  {snapshot.patient_notes}
                </p>
              )}
            </div>

            {/* 14-Day Adherence Card */}
            {adherence && (
              <div className="shrink-0 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-5 py-4 text-center min-w-[170px]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  14-Day Adherence
                </p>
                <p className="mt-1 text-3xl font-extrabold text-emerald-900 tabular-nums">
                  {adherence.adherence_percent}%
                </p>
                <p className="mt-0.5 text-xs text-emerald-800 tabular-nums">
                  {adherence.taken_count} taken of {adherence.logged_count}{" "}
                  logged
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-stone-100 pt-3 text-xs text-stone-500 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              Snapshot generated:{" "}
              {snapshot.generated_at ? formatDateTime(snapshot.generated_at) : ""}
            </span>
            {snapshot.expires_at && (
              <span>Link expires: {formatDateTime(snapshot.expires_at)}</span>
            )}
          </div>
        </section>

        {/* Active Prescriptions */}
        <section className="print-card rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <Pill className="h-5 w-5 text-teal-700" />
            Active Medication Regimen ({snapshot.medications?.length ?? 0})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-xs font-bold uppercase text-stone-500">
                  <th className="py-2 pr-4">Medication</th>
                  <th className="py-2 pr-4">Schedule</th>
                  <th className="py-2 pr-4">Safety Window</th>
                  <th className="py-2">Instructions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(snapshot.medications ?? []).map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 pr-4 font-semibold text-stone-900">
                      {m.name}{" "}
                      <span className="font-normal text-stone-600">
                        ({m.dosage})
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-stone-700 tabular-nums">
                      {m.scheduled_times.map(formatSlotTime).join(", ")}
                    </td>
                    <td className="py-3 pr-4 text-xs font-mono text-stone-600">
                      Min {m.min_interval_hours}h
                    </td>
                    <td className="py-3 text-xs text-stone-600">
                      {m.instructions || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Vitals */}
        <section className="print-card rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <Activity className="h-5 w-5 text-teal-700" />
            Recent Home Vitals
          </h2>
          {(snapshot.recent_vitals ?? []).length === 0 ? (
            <p className="text-xs text-stone-500">No vitals recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-stone-200 text-xs font-bold uppercase text-stone-500">
                    <th className="py-2 pr-4">Recorded</th>
                    <th className="py-2 pr-4">BP (mmHg)</th>
                    <th className="py-2 pr-4">HR (bpm)</th>
                    <th className="py-2 pr-4">Sugar (mg/dL)</th>
                    <th className="py-2 pr-4">Temp (°C)</th>
                    <th className="py-2">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {(snapshot.recent_vitals ?? []).map((v) => (
                    <tr key={v.id}>
                      <td className="py-2.5 pr-4 text-xs text-stone-700">
                        {formatDateTime(v.recorded_at)}
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-stone-900">
                        {v.systolic_bp && v.diastolic_bp
                          ? `${v.systolic_bp}/${v.diastolic_bp}`
                          : "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-stone-700">
                        {v.heart_rate ?? "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-stone-700">
                        {v.blood_sugar_mgdl ?? "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-stone-700">
                        {v.temperature_c ?? "—"}
                      </td>
                      <td className="py-2.5 text-xs text-stone-600">
                        {v.note || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Caregiver Handoff Observations */}
        <section className="print-card rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-teal-700" />
            Recent Family Observations &amp; Follow-Ups
          </h2>
          <div className="space-y-3">
            {(snapshot.recent_handoffs ?? []).map((h) => (
              <div
                key={h.id}
                className={`rounded-xl border p-4 space-y-1.5 ${
                  h.is_urgent
                    ? "border-amber-300 bg-amber-50/40"
                    : "border-stone-200 bg-[#FAF9F6]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-stone-900">
                    {h.author_name} •{" "}
                    <span className="capitalize">{h.shift_type} shift</span> (
                    {h.mood.replace("_", " ")})
                  </span>
                  <span className="text-stone-500 tabular-nums">
                    {formatDateTime(h.created_at)}
                  </span>
                </div>
                <p className="text-sm text-stone-700">{h.summary}</p>
                {h.action_needed && (
                  <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    Follow-up flagged: {h.action_needed}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Recent Dose Log (14d) */}
        <section className="print-card rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-700" />
            Recent Dose Administration Log (Last 14 Days)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-stone-200 font-bold uppercase text-stone-500">
                  <th className="py-2 pr-3">Date / Slot</th>
                  <th className="py-2 pr-3">Medication</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Logged By</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(snapshot.recent_doses ?? []).slice(0, 25).map((d) => (
                  <tr key={d.id}>
                    <td className="py-2 pr-3 text-stone-700">
                      {d.slot_date} • {formatSlotTime(d.slot_time)}
                    </td>
                    <td className="py-2 pr-3 font-semibold text-stone-900">
                      {d.medication_name} ({d.dosage})
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold capitalize ${
                          d.status === "taken"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-stone-700">
                      {d.logged_by_name}
                    </td>
                    <td className="py-2 text-stone-600">{d.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Footer */}
        <p className="text-center text-xs text-stone-500 pt-2">
          CareRelay Read-Only Clinician Snapshot • Shared via revocable
          PostgreSQL token without exposing family accounts or credentials.
          Informational care log only; not a certified medical record.
        </p>
      </main>
    </div>
  );
}
