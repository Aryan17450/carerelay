import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";

const password = process.env.CHECK_TEST_PASSWORD;
if (!password || password.length < 8) {
  console.error("Set CHECK_TEST_PASSWORD (min 8 chars) before running.");
  process.exit(1);
}

function localTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

async function createSignedInUser(tag) {
  const client = createClientFromEnv();
  const email = `verify-${tag}-${Date.now()}@example.com`;
  console.log("Created test user (delete afterwards):", email);

  const up = await client.auth.signUp.email({
    email,
    password,
    name: `Verify ${tag.toUpperCase()}`,
  });
  if (up.error) throw new Error(`signUp(${tag}): ${up.error.message}`);

  if (!up.data?.session) {
    const signIn = await client.auth.signIn.email({ email, password });
    if (signIn.error) throw new Error(`signIn(${tag}): ${signIn.error.message}`);
  }
  return { client, email };
}

let createdCircleId = null;
const { client: userA } = await createSignedInUser("a");
const { client: userB } = await createSignedInUser("b");
const anonClient = createClientFromEnv();

try {
  // 1. User A seeds a private demo Care Circle
  const today = localTodayIso();
  const seedRes = await userA.rpc("seed_demo_circle", {
    p_member_name: "Priya (Test)",
    p_today: today,
  });
  if (seedRes.error) {
    throw new Error(`seed_demo_circle failed: ${seedRes.error.message}`);
  }

  const { circle_id, share_token } = seedRes.data;
  createdCircleId = circle_id;

  const aMeds = await userA
    .from("medications")
    .select("id, name")
    .eq("circle_id", circle_id);
  if (aMeds.error) throw new Error(`User A read failed: ${aMeds.error.message}`);

  // 2. RLS Isolation: User B (outsider) sees 0 rows
  const bCircles = await userB
    .from("care_circles")
    .select("id")
    .eq("id", circle_id);
  const bMeds = await userB
    .from("medications")
    .select("id")
    .eq("circle_id", circle_id);
  const bLogs = await userB
    .from("dose_logs")
    .select("id")
    .eq("circle_id", circle_id);

  // 3. Signed-out (anon) cannot read private tables
  const anonMeds = await anonClient.from("medications").select("id");

  // 4. Two-Layer Double-Dose Guard
  const amlodipine = aMeds.data.find((m) => m.name === "Amlodipine");
  const slotGuard = await userA.rpc("log_medication_dose", {
    p_medication_id: amlodipine.id,
    p_slot_date: today,
    p_slot_time: "08:00",
    p_status: "taken",
    p_logged_by_name: "Arjun (Test)",
    p_notes: "Duplicate slot attempt",
    p_override_confirmed: false,
  });

  const intervalGuard = await userA.rpc("log_medication_dose", {
    p_medication_id: amlodipine.id,
    p_slot_date: today,
    p_slot_time: "09:30",
    p_status: "taken",
    p_logged_by_name: "Arjun (Test)",
    p_notes: "Too-soon interval attempt",
    p_override_confirmed: false,
  });

  // 5. Zero-Login Clinician Snapshot + Instant Revocation
  const snapValid = await anonClient.rpc("get_clinician_snapshot", {
    p_token: share_token,
  });

  const revokeRes = await userA
    .from("clinician_share_tokens")
    .update({ is_revoked: true })
    .eq("token", share_token)
    .select("id");
  if (revokeRes.error) {
    throw new Error(`Revoke failed: ${revokeRes.error.message}`);
  }

  const snapRevoked = await anonClient.rpc("get_clinician_snapshot", {
    p_token: share_token,
  });

  const checks = {
    userASees4Meds: aMeds.data.length === 4,
    userBBlockedByRls:
      (bCircles.data?.length ?? 0) === 0 &&
      (bMeds.data?.length ?? 0) === 0 &&
      (bLogs.data?.length ?? 0) === 0,
    anonBlockedFromTables: Boolean(anonMeds.error) || (anonMeds.data?.length ?? 0) === 0,
    layer1SlotGuardBlocked:
      slotGuard.data?.ok === false &&
      slotGuard.data?.guard_type === "slot_already_logged",
    layer2IntervalGuardBlocked:
      intervalGuard.data?.ok === false &&
      intervalGuard.data?.guard_type === "interval_too_soon",
    anonClinicianSnapshotValid:
      snapValid.data?.valid === true &&
      snapValid.data?.medications?.length === 4,
    revokedSnapshotBlocked: snapRevoked.data?.valid === false,
  };

  console.log("\nVerification Results:", checks);
  const allPassed = Object.values(checks).every(Boolean);
  console.log(allPassed ? "\nALL SECURITY & DOUBLE-DOSE CHECKS PASSED!" : "\nSOME CHECKS FAILED!");
  process.exitCode = allPassed ? 0 : 1;
} finally {
  if (createdCircleId !== null) {
    await userA.from("care_circles").delete().eq("id", createdCircleId);
    console.log("Cleaned up test circle:", createdCircleId);
  }
}
