export interface CareCircle {
  id: number;
  patient_name: string;
  patient_notes: string;
  invite_code: string;
  created_by: string;
  created_at: string;
}

export interface CircleMember {
  id: number;
  circle_id: number;
  user_id: string;
  member_name: string;
  role: "admin" | "caregiver";
  joined_at: string;
}

export interface Medication {
  id: number;
  circle_id: number;
  name: string;
  dosage: string;
  schedule_label: string;
  scheduled_times: string[];
  min_interval_hours: number;
  instructions: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
}

export type DoseStatus = "taken" | "skipped" | "delayed";

export interface DoseLog {
  id: number;
  circle_id: number;
  medication_id: number;
  slot_date: string;
  slot_time: string;
  status: DoseStatus;
  logged_by: string | null;
  logged_by_name: string;
  notes: string;
  override_confirmed: boolean;
  logged_at: string;
}

export type ShiftType = "morning" | "afternoon" | "evening" | "overnight";
export type PatientMood = "good" | "tired" | "uncomfortable" | "needs_attention";

export interface ShiftHandoff {
  id: number;
  circle_id: number;
  author_id: string | null;
  author_name: string;
  shift_type: ShiftType;
  shift_hours: number;
  mood: PatientMood;
  summary: string;
  action_needed: string;
  is_urgent: boolean;
  created_at: string;
}

export interface VitalsLog {
  id: number;
  circle_id: number;
  recorded_by: string | null;
  recorded_by_name: string;
  systolic_bp: number | null;
  diastolic_bp: number | null;
  heart_rate: number | null;
  blood_sugar_mgdl: number | null;
  temperature_c: number | null;
  note: string;
  recorded_at: string;
}

export interface ClinicianShareToken {
  id: number;
  circle_id: number;
  token: string;
  label: string;
  created_by: string | null;
  expires_at: string;
  is_revoked: boolean;
  created_at: string;
}

export interface CareEquityRow {
  circle_id: number;
  caregiver_name: string;
  shift_count: number;
  total_hours: number;
  doses_logged: number;
}

export interface LogDoseRpcResult {
  ok: boolean;
  guard_type?: "slot_already_logged" | "interval_too_soon" | "unauthenticated" | "not_found";
  medication_name?: string;
  dosage?: string;
  min_interval_hours?: number;
  message?: string;
  existing_log?: {
    id: number;
    status: DoseStatus;
    logged_by_name: string;
    logged_at: string;
    slot_time: string;
    notes: string;
  };
  dose_log?: DoseLog;
}

export interface ClinicianSnapshotPayload {
  valid: boolean;
  reason?: string;
  label?: string;
  expires_at?: string;
  generated_at?: string;
  patient_name?: string;
  patient_notes?: string;
  adherence_14d?: {
    taken_count: number;
    logged_count: number;
    expected_slots_14d: number;
    adherence_percent: number;
  };
  medications?: Array<{
    id: number;
    name: string;
    dosage: string;
    schedule_label: string;
    scheduled_times: string[];
    min_interval_hours: number;
    instructions: string;
  }>;
  recent_doses?: Array<{
    id: number;
    medication_name: string;
    dosage: string;
    slot_date: string;
    slot_time: string;
    status: DoseStatus;
    logged_by_name: string;
    notes: string;
    logged_at: string;
  }>;
  recent_vitals?: Array<{
    id: number;
    recorded_by_name: string;
    systolic_bp: number | null;
    diastolic_bp: number | null;
    heart_rate: number | null;
    blood_sugar_mgdl: number | null;
    temperature_c: number | null;
    note: string;
    recorded_at: string;
  }>;
  recent_handoffs?: Array<{
    id: number;
    author_name: string;
    shift_type: ShiftType;
    mood: PatientMood;
    summary: string;
    action_needed: string;
    is_urgent: boolean;
    created_at: string;
  }>;
}
