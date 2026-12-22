"use client";

import { useMemo, useState } from "react";
import {
  Pill,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Plus,
  SkipForward,
  AlertCircle,
  Loader2,
  X,
} from "lucide-react";
import type { DoseLog, DoseStatus, Medication } from "@/lib/types";
import {
  formatDateTime,
  formatRelativeTime,
  formatSlotTime,
  getTimePeriod,
} from "@/lib/format";

interface MedicationBoardProps {
  circleId: number;
  todayIso: string;
  activeCaregiverName: string;
  medications: Medication[];
  todayLogs: DoseLog[];
  onLogDose: (params: {
    medicationId: number;
    slotDate: string;
    slotTime: string;
    status: DoseStatus;
    notes?: string;
    overrideConfirmed?: boolean;
  }) => Promise<void>;
  onAddMedication: (med: {
    name: string;
    dosage: string;
    scheduleLabel: string;
    scheduledTimes: string[];
    minIntervalHours: number;
    instructions: string;
  }) => Promise<void>;
}

interface SlotItem {
  medication: Medication;
  slotTime: string;
  period: "Morning" | "Afternoon" | "Evening" | "Bedtime";
  log: DoseLog | undefined;
}

const PERIOD_ORDER: Array<"Morning" | "Afternoon" | "Evening" | "Bedtime"> = [
  "Morning",
  "Afternoon",
  "Evening",
  "Bedtime",
];

export function MedicationBoard({
  todayIso,
  activeCaregiverName,
  medications,
  todayLogs,
  onLogDose,
  onAddMedication,
}: MedicationBoardProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [medName, setMedName] = useState("");
  const [dosage, setDosage] = useState("");
  const [timesInput, setTimesInput] = useState("08:00, 20:00");
  const [minHours, setMinHours] = useState("8");
  const [instructions, setInstructions] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const groupedSlots = useMemo(() => {
    const logMap = new Map<string, DoseLog>();
    for (const log of todayLogs) {
      logMap.set(`${log.medication_id}-${log.slot_time}`, log);
    }

    const items: SlotItem[] = [];
    for (const med of medications) {
      if (!med.is_active) continue;
      for (const slotTime of med.scheduled_times) {
        items.push({
          medication: med,
          slotTime,
          period: getTimePeriod(slotTime),
          log: logMap.get(`${med.id}-${slotTime}`),
        });
      }
    }

    items.sort((a, b) => a.slotTime.localeCompare(b.slotTime));

    return PERIOD_ORDER.map((period) => ({
      period,
      slots: items.filter((item) => item.period === period),
    })).filter((group) => group.slots.length > 0);
  }, [medications, todayLogs]);

  async function triggerDose(
    medicationId: number,
    slotTime: string,
    status: DoseStatus,
    notes = ""
  ) {
    const key = `${medicationId}-${slotTime}-${status}`;
    setBusyKey(key);
    try {
      await onLogDose({
        medicationId,
        slotDate: todayIso,
        slotTime,
        status,
        notes,
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsedTimes = timesInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const validTimeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (
      parsedTimes.length === 0 ||
      parsedTimes.some((t) => !validTimeRegex.test(t))
    ) {
      setFormError(
        "Enter valid 24-hour times separated by commas (for example: 08:00, 20:00)."
      );
      return;
    }

    const intervalNum = Number(minHours);
    if (Number.isNaN(intervalNum) || intervalNum < 1 || intervalNum > 72) {
      setFormError("Minimum safe interval must be between 1 and 72 hours.");
      return;
    }

    const scheduleLabel =
      parsedTimes.length === 1
        ? `Once daily (${formatSlotTime(parsedTimes[0])})`
        : `${parsedTimes.length}x daily (${parsedTimes
            .map(formatSlotTime)
            .join(" & ")})`;

    setAdding(true);
    try {
      await onAddMedication({
        name: medName.trim(),
        dosage: dosage.trim(),
        scheduleLabel,
        scheduledTimes: parsedTimes,
        minIntervalHours: intervalNum,
        instructions: instructions.trim(),
      });
      setMedName("");
      setDosage("");
      setTimesInput("08:00");
      setMinHours("8");
      setInstructions("");
      setShowAddForm(false);
    } catch {
      setFormError("Could not save medication. Please try again.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Pill className="h-5 w-5 text-teal-700" />
            Today&rsquo;s Medication Schedule
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Logging as{" "}
            <span className="font-semibold text-teal-800">
              {activeCaregiverName}
            </span>{" "}
            • Every tap is checked atomically by PostgreSQL Double-Dose Guard
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800 transition-colors"
        >
          {showAddForm ? (
            <>
              <X className="h-4 w-4" /> Close
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" /> Add Medication
            </>
          )}
        </button>
      </div>

      {/* Add Medication Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-2xl border border-teal-200 bg-teal-50/40 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-900">
              Add New Prescription to Circle
            </h3>
            <span className="text-[11px] font-medium text-teal-800">
              Protected by RLS
            </span>
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Medication Name *
              </label>
              <input
                type="text"
                required
                value={medName}
                onChange={(e) => setMedName(e.target.value)}
                placeholder="e.g., Losartan"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Dosage *
              </label>
              <input
                type="text"
                required
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="e.g., 50 mg"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Scheduled Times (24h, comma-separated) *
              </label>
              <input
                type="text"
                required
                value={timesInput}
                onChange={(e) => setTimesInput(e.target.value)}
                placeholder="08:00, 20:00"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-mono text-stone-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Double-Dose Guard Window (hours) *
              </label>
              <input
                type="number"
                required
                min={1}
                max={72}
                value={minHours}
                onChange={(e) => setMinHours(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm tabular-nums text-stone-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Caregiver Instructions
            </label>
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g., Take after food with warm water"
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-200/60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={adding}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {adding && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Medication
            </button>
          </div>
        </form>
      )}

      {/* Medication Slots */}
      {groupedSlots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
          <Pill className="mx-auto h-8 w-8 text-stone-400" />
          <p className="mt-2 text-sm font-semibold text-stone-700">
            No medications scheduled yet
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Click &ldquo;Add Medication&rdquo; above to configure daily pill
            times and Double-Dose Guard safety windows.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedSlots.map(({ period, slots }) => (
            <div key={period} className="space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  {period}
                </span>
                <div className="h-px flex-1 bg-stone-200/80" />
              </div>

              <div className="space-y-3">
                {slots.map(({ medication, slotTime, log }) => {
                  const taken = log?.status === "taken";
                  const skipped = log?.status === "skipped";
                  const giveKey = `${medication.id}-${slotTime}-taken`;
                  const skipKey = `${medication.id}-${slotTime}-skipped`;
                  const extraKey = `${medication.id}-extra-taken`;

                  return (
                    <div
                      key={`${medication.id}-${slotTime}`}
                      className={`rounded-2xl border p-4 sm:p-5 transition-all ${
                        taken
                          ? "border-emerald-200 bg-emerald-50/45"
                          : skipped
                          ? "border-amber-200 bg-amber-50/40"
                          : "border-stone-200 bg-white shadow-2xs"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1 text-xs font-bold font-mono text-stone-700 tabular-nums">
                              <Clock className="h-3.5 w-3.5 text-teal-700" />
                              {formatSlotTime(slotTime)}
                            </span>
                            <h3 className="text-base font-bold text-stone-900">
                              {medication.name}{" "}
                              <span className="font-semibold text-stone-600">
                                {medication.dosage}
                              </span>
                            </h3>
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600 border border-stone-200">
                              {medication.min_interval_hours}h guard
                            </span>
                          </div>

                          {medication.instructions && (
                            <p className="text-xs leading-relaxed text-stone-600">
                              {medication.instructions}
                            </p>
                          )}

                          {log && (
                            <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                              {taken ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                  Given by {log.logged_by_name} •{" "}
                                  <span className="tabular-nums">
                                    {formatDateTime(log.logged_at)} (
                                    {formatRelativeTime(log.logged_at)})
                                  </span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                                  <AlertCircle className="h-4 w-4 text-amber-600" />
                                  Marked {log.status} by {log.logged_by_name} •{" "}
                                  {formatRelativeTime(log.logged_at)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {!log ? (
                            <>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  triggerDose(medication.id, slotTime, "taken")
                                }
                                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 transition-colors disabled:opacity-50"
                              >
                                {busyKey === giveKey ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="h-4 w-4" />
                                )}
                                Mark Given
                              </button>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  triggerDose(
                                    medication.id,
                                    slotTime,
                                    "skipped",
                                    "Skipped by caregiver"
                                  )
                                }
                                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                              >
                                {busyKey === skipKey ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <SkipForward className="h-3.5 w-3.5" />
                                )}
                                Skip
                              </button>
                            </>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  triggerDose(medication.id, slotTime, "taken")
                                }
                                title="Attempts to log this same scheduled slot again — triggers Layer 1 PostgreSQL Double-Dose Guard"
                                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors disabled:opacity-50"
                              >
                                {busyKey === giveKey ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <ShieldAlert className="h-3.5 w-3.5" />
                                )}
                                Test Slot Guard
                              </button>
                              {taken && (
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={async () => {
                                    const now = new Date();
                                    let hh = now.getHours();
                                    let mm = now.getMinutes();
                                    let t = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
                                    if (t === slotTime) {
                                      mm = (mm + 1) % 60;
                                      if (mm === 0) hh = (hh + 1) % 24;
                                      t = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
                                    }
                                    setBusyKey(extraKey);
                                    try {
                                      await onLogDose({
                                        medicationId: medication.id,
                                        slotDate: todayIso,
                                        slotTime: t,
                                        status: "taken",
                                        notes: "Unscheduled extra dose attempt",
                                      });
                                    } finally {
                                      setBusyKey(null);
                                    }
                                  }}
                                  title={`Attempts an unscheduled dose right now — triggers Layer 2 ${medication.min_interval_hours}h Safety Window`}
                                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 transition-colors disabled:opacity-50"
                                >
                                  {busyKey === extraKey ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Clock className="h-3.5 w-3.5" />
                                  )}
                                  Test {medication.min_interval_hours}h Window
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
