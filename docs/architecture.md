# CareRelay — Architecture Overview

CareRelay is a shared family caregiving handoff and medication-safety coordinator built with **Next.js 16 (TypeScript + Tailwind CSS)** and **AWS Amplify Gen 3** (Managed Hosting, Managed Auth via Better Auth, Serverless PostgreSQL 17, PostgREST Data API, and SQL Row-Level Security).

## Core Capabilities
1. **Care Circles & Role-Based RLS:** Families organize around a private Care Circle (`public.care_circles`, `public.circle_members`). Multi-member Row-Level Security uses a `private.my_circle_ids()` helper function to prevent `42P17` RLS recursion.
2. **Two-Layer Database-Enforced Double-Dose Guard:**
   - `UNIQUE (medication_id, slot_date, slot_time)` on `public.dose_logs` atomically prevents concurrent duplicate logging for the same scheduled slot.
   - A PostgreSQL `BEFORE INSERT` trigger checks `min_interval_hours` to block accidental off-schedule double-dosing within the safety window.
3. **Structured Shift Handoffs & Care Equity Ledger:** Rotating caregivers log shift handoffs (`public.shift_handoffs`) and vitals (`public.vitals_logs`). A `security_invoker = true` PostgreSQL view (`public.care_equity_summary`) summarizes 14-day caregiver effort transparently while respecting RLS.
4. **Zero-Login Revocable Clinician Snapshot:** Circle admins generate time-limited share tokens (`public.clinician_share_tokens`). Doctors open `/snapshot/<token>`, which calls a scoped RPC (`public.get_clinician_snapshot`) returning sanitized 14-day adherence, vitals, and handoff highlights without opening public RLS access to health tables.
