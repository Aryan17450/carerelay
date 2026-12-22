"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  HeartHandshake,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Plus,
  Users,
  AlertTriangle,
  Pill,
  FileHeart,
  Loader2,
  UserCircle2,
  CheckCircle2,
  X,
} from "lucide-react";
import { getBackendClient } from "@/lib/amplify-client";
import { getLocalTodayIso, randomTokenHex } from "@/lib/format";
import type {
  CareCircle,
  CareEquityRow,
  ClinicianShareToken,
  DoseLog,
  DoseStatus,
  LogDoseRpcResult,
  Medication,
  PatientMood,
  ShiftHandoff,
  ShiftType,
  VitalsLog,
} from "@/lib/types";
import { MedicationBoard } from "@/components/MedicationBoard";
import { HandoffAndVitals } from "@/components/HandoffAndVitals";
import { CareEquityAndSharing } from "@/components/CareEquityAndSharing";
import { DoubleDoseGuardModal } from "@/components/DoubleDoseGuardModal";

interface PendingOverrideContext {
  medicationId: number;
  slotDate: string;
  slotTime: string;
  status: DoseStatus;
}

export default function DashboardPage() {
  const router = useRouter();
  const todayIso = useMemo(() => getLocalTodayIso(), []);

  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<{
    id: string;
    name?: string | null;
    email?: string | null;
  } | null>(null);

  const [circles, setCircles] = useState<CareCircle[]>([]);
  const [activeCircleId, setActiveCircleId] = useState<number | null>(null);

  const [medications, setMedications] = useState<Medication[]>([]);
  const [todayLogs, setTodayLogs] = useState<DoseLog[]>([]);
  const [handoffs, setHandoffs] = useState<ShiftHandoff[]>([]);
  const [vitals, setVitals] = useState<VitalsLog[]>([]);
  const [shareTokens, setShareTokens] = useState<ClinicianShareToken[]>([]);
  const [equityRows, setEquityRows] = useState<CareEquityRow[]>([]);

  const [activeCaregiverName, setActiveCaregiverName] =
    useState("Priya (Sister)");
  const [mobileTab, setMobileTab] = useState<"meds" | "handoffs" | "share">(
    "meds"
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [guardResult, setGuardResult] = useState<LogDoseRpcResult | null>(null);
  const [pendingOverride, setPendingOverride] =
    useState<PendingOverrideContext | null>(null);

  // Onboarding / Circle Management Modal State
  const [showCircleModal, setShowCircleModal] = useState(false);
  const [newPatientName, setNewPatientName] = useState("");
  const [newPatientNotes, setNewPatientNotes] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [circleBusy, setCircleBusy] = useState(false);

  const activeCircle = useMemo(
    () => circles.find((c) => c.id === activeCircleId) ?? null,
    [circles, activeCircleId]
  );

  function notify(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  const loadCircleData = useCallback(
    async (circleId: number, silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const backend = getBackendClient();
        const [medRes, logRes, handoffRes, vitalsRes, tokenRes, equityRes] =
          await Promise.all([
            backend
              .from("medications")
              .select("*")
              .eq("circle_id", circleId)
              .order("id", { ascending: true }),
            backend
              .from("dose_logs")
              .select("*")
              .eq("circle_id", circleId)
              .eq("slot_date", todayIso)
              .order("logged_at", { ascending: false }),
            backend
              .from("shift_handoffs")
              .select("*")
              .eq("circle_id", circleId)
              .order("created_at", { ascending: false })
              .limit(15),
            backend
              .from("vitals_logs")
              .select("*")
              .eq("circle_id", circleId)
              .order("recorded_at", { ascending: false })
              .limit(10),
            backend
              .from("clinician_share_tokens")
              .select("*")
              .eq("circle_id", circleId)
              .order("created_at", { ascending: false }),
            backend
              .from("care_equity_summary")
              .select("*")
              .eq("circle_id", circleId),
          ]);

        if (medRes.data) setMedications(medRes.data as Medication[]);
        if (logRes.data) setTodayLogs(logRes.data as DoseLog[]);
        if (handoffRes.data) setHandoffs(handoffRes.data as ShiftHandoff[]);
        if (vitalsRes.data) setVitals(vitalsRes.data as VitalsLog[]);
        if (tokenRes.data)
          setShareTokens(tokenRes.data as ClinicianShareToken[]);
        if (equityRes.data) setEquityRows(equityRes.data as CareEquityRow[]);
        setNowMs(Date.now());
      } catch {
        if (!silent) notify("error", "Could not refresh Care Circle data.");
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [todayIso]
  );

  const loadCircles = useCallback(async () => {
    const backend = getBackendClient();
    const { data, error } = await backend
      .from("care_circles")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      notify("error", "Unable to load your Care Circles.");
      return [];
    }
    const list = (data as CareCircle[]) ?? [];
    setCircles(list);
    return list;
  }, []);

  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        const backend = getBackendClient();
        const { data } = await backend.auth.getSession();
        const sessionUser = data?.session?.user;
        if (!sessionUser) {
          router.replace("/");
          return;
        }
        if (!mounted) return;
        setUser(sessionUser);
        const defaultName = sessionUser.name?.trim() || "Family Caregiver";
        setActiveCaregiverName(defaultName);

        const list = await loadCircles();
        if (mounted && list.length > 0) {
          setActiveCircleId(list[0].id);
          await loadCircleData(list[0].id, true);
        }
      } catch {
        router.replace("/");
      } finally {
        if (mounted) setBooting(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, [loadCircleData, loadCircles, router]);

  // Gentle 15-second client polling (recommended by Amplify Gen 3 skill in place of WebSockets)
  useEffect(() => {
    if (!activeCircleId) return;
    const timer = setInterval(() => {
      loadCircleData(activeCircleId, true);
    }, 15000);
    return () => clearInterval(timer);
  }, [activeCircleId, loadCircleData]);

  async function handleSelectCircle(circleId: number) {
    setActiveCircleId(circleId);
    await loadCircleData(circleId);
  }

  async function handleSeedDemo() {
    setCircleBusy(true);
    try {
      const backend = getBackendClient();
      const res = await backend.rpc("seed_demo_circle", {
        p_member_name: activeCaregiverName,
        p_today: todayIso,
      });
      if (res.error) {
        notify("error", "Could not create sample Care Circle.");
        return;
      }
      const list = await loadCircles();
      if (list.length > 0) {
        setActiveCircleId(list[0].id);
        await loadCircleData(list[0].id);
      }
      setShowCircleModal(false);
      notify(
        "success",
        "Sample family circle loaded! Try tapping 'Test Slot Guard' on 8:00 AM Amlodipine."
      );
    } finally {
      setCircleBusy(false);
    }
  }

  async function handleCreateCircle(e: React.FormEvent) {
    e.preventDefault();
    if (!newPatientName.trim()) return;
    setCircleBusy(true);
    try {
      const backend = getBackendClient();
      const res = await backend.rpc("create_care_circle", {
        p_patient_name: newPatientName.trim(),
        p_patient_notes: newPatientNotes.trim(),
        p_member_name: activeCaregiverName,
      });
      if (res.error) {
        notify("error", "Could not create Care Circle.");
        return;
      }
      setNewPatientName("");
      setNewPatientNotes("");
      const list = await loadCircles();
      if (list.length > 0) {
        setActiveCircleId(list[0].id);
        await loadCircleData(list[0].id);
      }
      setShowCircleModal(false);
      notify("success", "Care Circle created! Add daily medications below.");
    } finally {
      setCircleBusy(false);
    }
  }

  async function handleJoinCircle(e: React.FormEvent) {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setCircleBusy(true);
    try {
      const backend = getBackendClient();
      const res = await backend.rpc("join_circle_by_code", {
        p_invite_code: joinCode.trim(),
        p_member_name: activeCaregiverName,
      });
      const payload = res.data as
        | { ok: boolean; error?: string; circle_id?: number; patient_name?: string }
        | null;
      if (res.error || !payload?.ok) {
        notify(
          "error",
          payload?.error || "Could not join Care Circle. Check the invite code."
        );
        return;
      }
      setJoinCode("");
      const list = await loadCircles();
      const targetId = payload.circle_id ?? list[0]?.id;
      if (targetId) {
        setActiveCircleId(targetId);
        await loadCircleData(targetId);
      }
      setShowCircleModal(false);
      notify("success", `Joined ${payload.patient_name}'s Care Circle!`);
    } finally {
      setCircleBusy(false);
    }
  }

  async function handleLogDose(params: {
    medicationId: number;
    slotDate: string;
    slotTime: string;
    status: DoseStatus;
    notes?: string;
    overrideConfirmed?: boolean;
  }) {
    if (!activeCircleId) return;
    const backend = getBackendClient();
    const res = await backend.rpc("log_medication_dose", {
      p_medication_id: params.medicationId,
      p_slot_date: params.slotDate,
      p_slot_time: params.slotTime,
      p_status: params.status,
      p_logged_by_name: activeCaregiverName,
      p_notes: params.notes ?? "",
      p_override_confirmed: params.overrideConfirmed ?? false,
    });

    if (res.error) {
      notify(
        "error",
        "Database safety rule blocked this request. Refreshing latest logs..."
      );
      await loadCircleData(activeCircleId);
      return;
    }

    const result = res.data as LogDoseRpcResult;
    if (!result.ok) {
      setGuardResult(result);
      setPendingOverride({
        medicationId: params.medicationId,
        slotDate: params.slotDate,
        slotTime: params.slotTime,
        status: params.status,
      });
      await loadCircleData(activeCircleId, true);
      return;
    }

    setGuardResult(null);
    setPendingOverride(null);
    notify(
      "success",
      `Logged ${params.status} by ${activeCaregiverName} cleanly.`
    );
    await loadCircleData(activeCircleId, true);
  }

  async function handleConfirmOverride(reason: string) {
    if (!pendingOverride) return;
    await handleLogDose({
      ...pendingOverride,
      notes: `Clinical override: ${reason}`,
      overrideConfirmed: true,
    });
  }

  async function handleAddMedication(med: {
    name: string;
    dosage: string;
    scheduleLabel: string;
    scheduledTimes: string[];
    minIntervalHours: number;
    instructions: string;
  }) {
    if (!activeCircleId) return;
    const backend = getBackendClient();
    const { error } = await backend.from("medications").insert({
      circle_id: activeCircleId,
      name: med.name,
      dosage: med.dosage,
      schedule_label: med.scheduleLabel,
      scheduled_times: med.scheduledTimes,
      min_interval_hours: med.minIntervalHours,
      instructions: med.instructions,
    });
    if (error) {
      notify("error", "Could not save medication.");
      throw new Error(error.message);
    }
    notify("success", `Added ${med.name} (${med.dosage}) with ${med.minIntervalHours}h guard.`);
    await loadCircleData(activeCircleId, true);
  }

  async function handleAddHandoff(payload: {
    shiftType: ShiftType;
    shiftHours: number;
    mood: PatientMood;
    summary: string;
    actionNeeded: string;
    isUrgent: boolean;
  }) {
    if (!activeCircleId) return;
    const backend = getBackendClient();
    const { error } = await backend.from("shift_handoffs").insert({
      circle_id: activeCircleId,
      author_name: activeCaregiverName,
      shift_type: payload.shiftType,
      shift_hours: payload.shiftHours,
      mood: payload.mood,
      summary: payload.summary,
      action_needed: payload.actionNeeded,
      is_urgent: payload.isUrgent,
    });
    if (error) {
      notify("error", "Could not post shift handoff.");
      return;
    }
    notify("success", "Shift handoff posted and Care Equity updated.");
    await loadCircleData(activeCircleId, true);
  }

  async function handleAddVitals(payload: {
    systolicBp: number | null;
    diastolicBp: number | null;
    heartRate: number | null;
    bloodSugar: number | null;
    temperatureC: number | null;
    note: string;
  }) {
    if (!activeCircleId) return;
    const backend = getBackendClient();
    const { error } = await backend.from("vitals_logs").insert({
      circle_id: activeCircleId,
      recorded_by_name: activeCaregiverName,
      systolic_bp: payload.systolicBp,
      diastolic_bp: payload.diastolicBp,
      heart_rate: payload.heartRate,
      blood_sugar_mgdl: payload.bloodSugar,
      temperature_c: payload.temperatureC,
      note: payload.note,
    });
    if (error) {
      notify("error", "Could not save vitals reading.");
      return;
    }
    notify("success", "Vitals reading saved to timeline.");
    await loadCircleData(activeCircleId, true);
  }

  async function handleCreateShareToken(label: string, hoursValid: number) {
    if (!activeCircleId) return;
    const backend = getBackendClient();
    const expiresAt = new Date(
      Date.now() + hoursValid * 3600 * 1000
    ).toISOString();
    const { error } = await backend.from("clinician_share_tokens").insert({
      circle_id: activeCircleId,
      token: randomTokenHex(16),
      label,
      expires_at: expiresAt,
    });
    if (error) {
      notify("error", "Could not create clinician snapshot link.");
      return;
    }
    notify("success", "Doctor visit summary link generated!");
    await loadCircleData(activeCircleId, true);
  }

  async function handleRevokeShareToken(tokenId: number) {
    if (!activeCircleId) return;
    const backend = getBackendClient();
    const { error } = await backend
      .from("clinician_share_tokens")
      .update({ is_revoked: true })
      .eq("id", tokenId);
    if (error) {
      notify("error", "Could not revoke link.");
      return;
    }
    notify("success", "Clinician link revoked immediately.");
    await loadCircleData(activeCircleId, true);
  }

  async function handleSignOut() {
    const backend = getBackendClient();
    await backend.auth.signOut();
    router.replace("/");
  }

  const totalScheduledToday = medications.reduce(
    (sum, m) => sum + (m.is_active ? m.scheduled_times.length : 0),
    0
  );
  const takenTodayCount = todayLogs.filter((l) => l.status === "taken").length;
  const urgentCount = handoffs.filter((h) => h.is_urgent).length;
  const activeLinksCount = shareTokens.filter(
    (t) => !t.is_revoked && new Date(t.expires_at).getTime() > nowMs
  ).length;

  const caregiverPresets = useMemo(() => {
    const base = new Set<string>([
      user?.name?.trim() || "Priya (Sister)",
      "Priya (Sister)",
      "Arjun (Brother)",
      "Aunt Meera",
    ]);
    return Array.from(base);
  }, [user?.name]);

  if (booting) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-stone-600">
        <Loader2 className="h-7 w-7 animate-spin text-teal-700" />
        <p className="text-sm font-medium">Loading your Care Circle...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight text-stone-900">
                  CareRelay
                </span>
                {circles.length > 0 && (
                  <select
                    aria-label="Select Care Circle"
                    value={activeCircleId ?? ""}
                    onChange={(e) => handleSelectCircle(Number(e.target.value))}
                    className="rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-bold text-stone-800 focus:border-teal-600 focus:outline-none"
                  >
                    {circles.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.patient_name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Rotating Shift Persona Switcher */}
            {activeCircle && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50/70 px-2.5 py-1.5">
                <UserCircle2 className="h-4 w-4 text-teal-700 shrink-0" />
                <span className="text-[11px] font-semibold text-teal-900 hidden sm:inline">
                  On Shift:
                </span>
                <select
                  aria-label="Active caregiver logging shift"
                  value={activeCaregiverName}
                  onChange={(e) => setActiveCaregiverName(e.target.value)}
                  className="bg-transparent text-xs font-bold text-teal-900 focus:outline-none"
                >
                  {caregiverPresets.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowCircleModal(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New / Join Circle</span>
            </button>

            {activeCircleId && (
              <button
                type="button"
                onClick={() => loadCircleData(activeCircleId)}
                disabled={refreshing}
                aria-label="Refresh Care Circle"
                className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
              </button>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 pt-3">
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium shadow-2xs ${
              toast.kind === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            <span className="flex items-center gap-2">
              {toast.kind === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              )}
              {toast.text}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-6 space-y-6">
        {!activeCircle ? (
          /* Onboarding for Brand-New Account */
          <div className="mx-auto max-w-3xl space-y-6 py-6">
            <div className="text-center space-y-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">
                Welcome to CareRelay, {user?.name || "Caregiver"}
              </h1>
              <p className="text-sm text-stone-600">
                Start a private family Care Circle, join one with a relative&rsquo;s
                invite code, or load a realistic sample family to explore right
                away.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-teal-200 bg-teal-50/60 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-700 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  <Sparkles className="h-3 w-3" /> Instant Exploration
                </span>
                <h2 className="mt-2 text-lg font-bold text-stone-900">
                  Load Sample Family Circle (Ramesh Sharma)
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  Pre-populates 4 medications, today&rsquo;s 8:00 AM dose
                  (ready to test the Double-Dose Guard!), vitals, shift
                  handoffs, and a live Doctor Summary link.
                </p>
              </div>
              <button
                type="button"
                disabled={circleBusy}
                onClick={handleSeedDemo}
                className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {circleBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Load Sample Circle
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <form
                onSubmit={handleCreateCircle}
                className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4"
              >
                <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                  <Plus className="h-4 w-4 text-teal-700" />
                  Create a New Care Circle
                </h3>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Loved One&rsquo;s Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPatientName}
                    onChange={(e) => setNewPatientName(e.target.value)}
                    placeholder="e.g., Ramesh Sharma (Dad)"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Care Notes / Allergies
                  </label>
                  <textarea
                    rows={2}
                    value={newPatientNotes}
                    onChange={(e) => setNewPatientNotes(e.target.value)}
                    placeholder="Allergies, doctor preferences, key reminders..."
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={circleBusy}
                  className="w-full rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  Create Care Circle
                </button>
              </form>

              <form
                onSubmit={handleJoinCircle}
                className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                    <Users className="h-4 w-4 text-teal-700" />
                    Join with Family Invite Code
                  </h3>
                  <p className="text-xs text-stone-600">
                    Already have a family circle? Paste the 11-character code
                    (e.g., <code className="font-mono">CARE-7X4K2A</code>) from
                    your relative.
                  </p>
                  <input
                    type="text"
                    required
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="CARE-XXXXXX"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-mono uppercase tracking-widest"
                  />
                </div>
                <button
                  type="submit"
                  disabled={circleBusy}
                  className="w-full rounded-xl border border-teal-700 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-50"
                >
                  Join Care Circle
                </button>
              </form>
            </div>
          </div>
        ) : (
          <>
            {/* Patient Hero Context + KPI Strip */}
            <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900">
                      {activeCircle.patient_name}
                    </h1>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Double-Dose Guard Active
                    </span>
                  </div>
                  {activeCircle.patient_notes && (
                    <p className="mt-1.5 text-sm text-stone-600 max-w-3xl leading-relaxed">
                      {activeCircle.patient_notes}
                    </p>
                  )}
                </div>

                {/* Quick Metric Pills */}
                <div className="grid grid-cols-3 gap-2.5 shrink-0">
                  <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] px-3.5 py-2.5 text-center">
                    <div className="text-[11px] font-semibold text-stone-500 flex items-center justify-center gap-1">
                      <Pill className="h-3 w-3 text-teal-700" /> Today
                    </div>
                    <div className="mt-0.5 text-lg font-extrabold text-stone-900 tabular-nums">
                      {takenTodayCount}/{totalScheduledToday}
                    </div>
                  </div>
                  <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] px-3.5 py-2.5 text-center">
                    <div className="text-[11px] font-semibold text-stone-500 flex items-center justify-center gap-1">
                      <AlertTriangle className="h-3 w-3 text-amber-600" /> Urgent
                    </div>
                    <div className="mt-0.5 text-lg font-extrabold text-stone-900 tabular-nums">
                      {urgentCount}
                    </div>
                  </div>
                  <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] px-3.5 py-2.5 text-center">
                    <div className="text-[11px] font-semibold text-stone-500 flex items-center justify-center gap-1">
                      <FileHeart className="h-3 w-3 text-teal-700" /> Doc Links
                    </div>
                    <div className="mt-0.5 text-lg font-extrabold text-stone-900 tabular-nums">
                      {activeLinksCount}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Mobile Section Switcher */}
            <div className="flex lg:hidden rounded-xl bg-stone-200/70 p-1">
              {(
                [
                  ["meds", "Medications"],
                  ["handoffs", "Handoffs & Vitals"],
                  ["share", "Equity & Doctor"],
                ] as const
              ).map(([tabKey, tabLabel]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setMobileTab(tabKey)}
                  className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors ${
                    mobileTab === tabKey
                      ? "bg-white text-teal-900 shadow-xs"
                      : "text-stone-600"
                  }`}
                >
                  {tabLabel}
                </button>
              ))}
            </div>

            {/* Responsive Two-Column Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Medications + Shift Handoffs/Vitals */}
              <div className="lg:col-span-7 space-y-6">
                <div className={mobileTab === "meds" ? "block" : "hidden lg:block"}>
                  <MedicationBoard
                    circleId={activeCircle.id}
                    todayIso={todayIso}
                    activeCaregiverName={activeCaregiverName}
                    medications={medications}
                    todayLogs={todayLogs}
                    onLogDose={handleLogDose}
                    onAddMedication={handleAddMedication}
                  />
                </div>

                <div
                  className={
                    mobileTab === "handoffs" ? "block" : "hidden lg:block"
                  }
                >
                  <HandoffAndVitals
                    activeCaregiverName={activeCaregiverName}
                    handoffs={handoffs}
                    vitals={vitals}
                    onAddHandoff={handleAddHandoff}
                    onAddVitals={handleAddVitals}
                  />
                </div>
              </div>

              {/* Right Column: Doctor Snapshot + Care Equity + Invite Code */}
              <div
                className={`lg:col-span-5 ${
                  mobileTab === "share" ? "block" : "hidden lg:block"
                }`}
              >
                <CareEquityAndSharing
                  circle={activeCircle}
                  equityRows={equityRows}
                  shareTokens={shareTokens}
                  nowMs={nowMs}
                  onCreateShareToken={handleCreateShareToken}
                  onRevokeShareToken={handleRevokeShareToken}
                />
              </div>
            </div>
          </>
        )}
      </main>

      {/* Double-Dose Guard Safety Modal */}
      <DoubleDoseGuardModal
        guardResult={guardResult}
        onClose={() => {
          setGuardResult(null);
          setPendingOverride(null);
        }}
        onConfirmOverride={handleConfirmOverride}
      />

      {/* New / Join Circle Modal */}
      {showCircleModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900">
                Create or Join a Care Circle
              </h2>
              <button
                type="button"
                onClick={() => setShowCircleModal(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCircle} className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                Create New Circle
              </h3>
              <input
                type="text"
                required
                value={newPatientName}
                onChange={(e) => setNewPatientName(e.target.value)}
                placeholder="Patient name (e.g., Meera Devi — Mom)"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={newPatientNotes}
                onChange={(e) => setNewPatientNotes(e.target.value)}
                placeholder="Allergies / important notes (optional)"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={circleBusy}
                className="w-full rounded-xl bg-teal-700 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                Create Care Circle
              </button>
            </form>

            <div className="h-px bg-stone-200" />

            <form onSubmit={handleJoinCircle} className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                Join with Invite Code
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="CARE-XXXXXX"
                  className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono uppercase tracking-widest"
                />
                <button
                  type="submit"
                  disabled={circleBusy}
                  className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  Join
                </button>
              </div>
            </form>

            <div className="h-px bg-stone-200" />

            <button
              type="button"
              disabled={circleBusy}
              onClick={handleSeedDemo}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 py-2.5 text-xs font-bold text-teal-900 hover:bg-teal-100 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              Load Fresh Sample Family Circle
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
