"use client";

import { useState } from "react";
import {
  ClipboardList,
  Activity,
  AlertTriangle,
  Plus,
  Loader2,
  HeartPulse,
  Thermometer,
  Droplets,
  Clock,
} from "lucide-react";
import type {
  PatientMood,
  ShiftHandoff,
  ShiftType,
  VitalsLog,
} from "@/lib/types";
import { formatDateTime, formatRelativeTime } from "@/lib/format";

interface HandoffAndVitalsProps {
  activeCaregiverName: string;
  handoffs: ShiftHandoff[];
  vitals: VitalsLog[];
  onAddHandoff: (payload: {
    shiftType: ShiftType;
    shiftHours: number;
    mood: PatientMood;
    summary: string;
    actionNeeded: string;
    isUrgent: boolean;
  }) => Promise<void>;
  onAddVitals: (payload: {
    systolicBp: number | null;
    diastolicBp: number | null;
    heartRate: number | null;
    bloodSugar: number | null;
    temperatureC: number | null;
    note: string;
  }) => Promise<void>;
}

const MOOD_BADGE: Record<PatientMood, { label: string; style: string }> = {
  good: {
    label: "Feeling Good",
    style: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  tired: {
    label: "Tired",
    style: "bg-sky-50 text-sky-800 border-sky-200",
  },
  uncomfortable: {
    label: "Uncomfortable",
    style: "bg-amber-50 text-amber-800 border-amber-200",
  },
  needs_attention: {
    label: "Needs Attention",
    style: "bg-rose-50 text-rose-800 border-rose-200",
  },
};

export function HandoffAndVitals({
  activeCaregiverName,
  handoffs,
  vitals,
  onAddHandoff,
  onAddVitals,
}: HandoffAndVitalsProps) {
  const [shiftType, setShiftType] = useState<ShiftType>("evening");
  const [shiftHours, setShiftHours] = useState("4");
  const [mood, setMood] = useState<PatientMood>("good");
  const [summary, setSummary] = useState("");
  const [actionNeeded, setActionNeeded] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);
  const [postingHandoff, setPostingHandoff] = useState(false);

  const [showVitalsForm, setShowVitalsForm] = useState(false);
  const [systolic, setSystolic] = useState("124");
  const [diastolic, setDiastolic] = useState("78");
  const [heartRate, setHeartRate] = useState("72");
  const [bloodSugar, setBloodSugar] = useState("");
  const [tempC, setTempC] = useState("");
  const [vitalsNote, setVitalsNote] = useState("");
  const [postingVitals, setPostingVitals] = useState(false);

  const latestVitals = vitals[0];

  async function handleHandoffSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!summary.trim()) return;
    setPostingHandoff(true);
    try {
      await onAddHandoff({
        shiftType,
        shiftHours: Math.min(24, Math.max(0.5, Number(shiftHours) || 4)),
        mood,
        summary: summary.trim(),
        actionNeeded: actionNeeded.trim(),
        isUrgent,
      });
      setSummary("");
      setActionNeeded("");
      setIsUrgent(false);
    } finally {
      setPostingHandoff(false);
    }
  }

  async function handleVitalsSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPostingVitals(true);
    try {
      await onAddVitals({
        systolicBp: systolic ? Number(systolic) : null,
        diastolicBp: diastolic ? Number(diastolic) : null,
        heartRate: heartRate ? Number(heartRate) : null,
        bloodSugar: bloodSugar ? Number(bloodSugar) : null,
        temperatureC: tempC ? Number(tempC) : null,
        note: vitalsNote.trim(),
      });
      setVitalsNote("");
      setShowVitalsForm(false);
    } finally {
      setPostingVitals(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Vitals Snapshot Strip */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <Activity className="h-5 w-5 text-teal-700" />
            Recent Vitals
          </h2>
          <button
            type="button"
            onClick={() => setShowVitalsForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            <Plus className="h-3.5 w-3.5" />
            {showVitalsForm ? "Close" : "Log Vitals"}
          </button>
        </div>

        {showVitalsForm && (
          <form
            onSubmit={handleVitalsSubmit}
            className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-4 space-y-3"
          >
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Systolic BP
                </label>
                <input
                  type="number"
                  min={50}
                  max={260}
                  value={systolic}
                  onChange={(e) => setSystolic(e.target.value)}
                  placeholder="124"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Diastolic BP
                </label>
                <input
                  type="number"
                  min={30}
                  max={180}
                  value={diastolic}
                  onChange={(e) => setDiastolic(e.target.value)}
                  placeholder="78"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Heart Rate
                </label>
                <input
                  type="number"
                  min={30}
                  max={220}
                  value={heartRate}
                  onChange={(e) => setHeartRate(e.target.value)}
                  placeholder="72"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Blood Sugar
                </label>
                <input
                  type="number"
                  min={20}
                  max={600}
                  value={bloodSugar}
                  onChange={(e) => setBloodSugar(e.target.value)}
                  placeholder="mg/dL"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Temp (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={33}
                  max={43}
                  value={tempC}
                  onChange={(e) => setTempC(e.target.value)}
                  placeholder="36.8"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={vitalsNote}
                onChange={(e) => setVitalsNote(e.target.value)}
                placeholder="Context note (e.g., After evening walk, resting)"
                className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                disabled={postingVitals}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {postingVitals && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Save Reading
              </button>
            </div>
          </form>
        )}

        {latestVitals ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-3">
                <span className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                  <HeartPulse className="h-3.5 w-3.5 text-rose-600" /> Blood
                  Pressure
                </span>
                <p className="mt-1 text-lg font-extrabold text-stone-900 tabular-nums">
                  {latestVitals.systolic_bp && latestVitals.diastolic_bp
                    ? `${latestVitals.systolic_bp}/${latestVitals.diastolic_bp}`
                    : "—"}
                  <span className="ml-1 text-xs font-normal text-stone-500">
                    mmHg
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-3">
                <span className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                  <Activity className="h-3.5 w-3.5 text-teal-600" /> Heart Rate
                </span>
                <p className="mt-1 text-lg font-extrabold text-stone-900 tabular-nums">
                  {latestVitals.heart_rate ?? "—"}
                  <span className="ml-1 text-xs font-normal text-stone-500">
                    bpm
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-3">
                <span className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                  <Droplets className="h-3.5 w-3.5 text-amber-600" /> Blood
                  Sugar
                </span>
                <p className="mt-1 text-lg font-extrabold text-stone-900 tabular-nums">
                  {latestVitals.blood_sugar_mgdl ?? "—"}
                  <span className="ml-1 text-xs font-normal text-stone-500">
                    mg/dL
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-3">
                <span className="text-[11px] font-semibold text-stone-500 flex items-center gap-1">
                  <Thermometer className="h-3.5 w-3.5 text-sky-600" /> Temp
                </span>
                <p className="mt-1 text-lg font-extrabold text-stone-900 tabular-nums">
                  {latestVitals.temperature_c ?? "—"}
                  <span className="ml-1 text-xs font-normal text-stone-500">
                    °C
                  </span>
                </p>
              </div>
            </div>
            <p className="text-xs text-stone-500 tabular-nums">
              Latest reading by{" "}
              <strong className="text-stone-700">
                {latestVitals.recorded_by_name}
              </strong>{" "}
              • {formatDateTime(latestVitals.recorded_at)}
              {latestVitals.note ? ` — "${latestVitals.note}"` : ""}
            </p>
          </div>
        ) : (
          <p className="text-xs text-stone-500">
            No vitals logged yet. Click &ldquo;Log Vitals&rdquo; to record blood
            pressure, sugar, or temperature.
          </p>
        )}
      </div>

      {/* Shift Handoff Composer + Timeline */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-5">
        <div>
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-teal-700" />
            Shift Handoff Log
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Pass a structured 20-second update to the next relative on shift —
            also updates the 14-day Care Equity Ledger.
          </p>
        </div>

        <form
          onSubmit={handleHandoffSubmit}
          className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Shift Block
              </label>
              <select
                value={shiftType}
                onChange={(e) => setShiftType(e.target.value as ShiftType)}
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900"
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
                <option value="overnight">Overnight</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Hours Covered
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="24"
                value={shiftHours}
                onChange={(e) => setShiftHours(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm tabular-nums text-stone-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                Patient Comfort
              </label>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value as PatientMood)}
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900"
              >
                <option value="good">Feeling Good</option>
                <option value="tired">Tired</option>
                <option value="uncomfortable">Uncomfortable</option>
                <option value="needs_attention">Needs Attention</option>
              </select>
            </div>
          </div>

          <textarea
            required
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder={`Handoff summary from ${activeCaregiverName} (meals, sleep, symptoms, mood)...`}
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
          />

          <input
            type="text"
            value={actionNeeded}
            onChange={(e) => setActionNeeded(e.target.value)}
            placeholder="Next caregiver action item (optional, e.g., Refill Aspirin strip or mention dizziness to Dr. Rao)"
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isUrgent}
                onChange={(e) => setIsUrgent(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-rose-600 focus:ring-rose-500"
              />
              Flag as urgent follow-up for next caregiver
            </label>
            <button
              type="submit"
              disabled={postingHandoff || !summary.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {postingHandoff && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              Post Shift Handoff
            </button>
          </div>
        </form>

        {/* Handoff Feed */}
        <div className="space-y-3">
          {handoffs.length === 0 ? (
            <p className="text-xs text-stone-500 text-center py-4">
              No shift handoffs logged yet.
            </p>
          ) : (
            handoffs.map((h) => {
              const moodInfo = MOOD_BADGE[h.mood];
              return (
                <article
                  key={h.id}
                  className={`rounded-xl border p-4 space-y-2 ${
                    h.is_urgent
                      ? "border-amber-300 bg-amber-50/40"
                      : "border-stone-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-stone-900">
                        {h.author_name}
                      </span>
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-stone-700">
                        {h.shift_type} • {Number(h.shift_hours).toFixed(1)}h
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${moodInfo.style}`}
                      >
                        {moodInfo.label}
                      </span>
                    </div>
                    <span className="text-xs text-stone-500 inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3" />
                      {formatRelativeTime(h.created_at)}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed text-stone-700">
                    {h.summary}
                  </p>

                  {h.action_needed && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-950">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Next Step:</strong> {h.action_needed}
                      </span>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
