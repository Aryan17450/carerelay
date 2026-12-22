"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  HeartHandshake,
  ShieldAlert,
  ClipboardCheck,
  FileHeart,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Lock,
  Loader2,
} from "lucide-react";
import { getBackendClient } from "@/lib/amplify-client";
import { formatAuthError, getLocalTodayIso, randomTokenHex } from "@/lib/format";

export default function HomePage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [signedInUser, setSignedInUser] = useState<{
    id: string;
    name?: string | null;
    email?: string | null;
  } | null>(null);

  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [launchingDemo, setLaunchingDemo] = useState(false);

  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const backend = getBackendClient();
        const { data } = await backend.auth.getSession();
        if (active && data?.session?.user) {
          setSignedInUser(data.session.user);
        }
      } catch {
        // Handled cleanly on interaction
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    check();
    return () => {
      active = false;
    };
  }, []);

  async function upsertProfile(userId: string, displayName: string) {
    const backend = getBackendClient();
    await backend
      .from("profiles")
      .upsert({ id: userId, display_name: displayName }, { onConflict: "id" });
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);

    try {
      const backend = getBackendClient();
      if (authMode === "signup") {
        const cleanName = name.trim() || "Family Caregiver";
        const signUpRes = await backend.auth.signUp.email({
          email: email.trim(),
          password,
          name: cleanName,
        });
        if (signUpRes.error) {
          setAuthError(formatAuthError(signUpRes.error));
          return;
        }
        if (!signUpRes.data?.session) {
          const signInRes = await backend.auth.signIn.email({
            email: email.trim(),
            password,
          });
          if (signInRes.error) {
            setAuthError(formatAuthError(signInRes.error));
            return;
          }
        }
        const sess = await backend.auth.getSession();
        if (sess.data?.session?.user?.id) {
          await upsertProfile(sess.data.session.user.id, cleanName);
        }
        router.push("/dashboard");
      } else {
        const signInRes = await backend.auth.signIn.email({
          email: email.trim(),
          password,
        });
        if (signInRes.error) {
          setAuthError(formatAuthError(signInRes.error));
          return;
        }
        router.push("/dashboard");
      }
    } catch {
      setAuthError(
        "Unable to reach the CareRelay backend. Make sure the Amplify backend is running."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLaunchDemo() {
    setAuthError(null);
    setLaunchingDemo(true);
    try {
      const backend = getBackendClient();

      // Always create a fresh isolated demo session so two judges never overwrite each other's data
      const existing = await backend.auth.getSession();
      if (existing.data?.session) {
        await backend.auth.signOut();
      }

      const suffix = randomTokenHex(4);
      const demoEmail = `demo-${suffix}@carerelay.app`;
      const demoPassword = `CareRelay#${randomTokenHex(6)}`;
      const demoName = "Priya (Sister)";

      const up = await backend.auth.signUp.email({
        email: demoEmail,
        password: demoPassword,
        name: demoName,
      });
      if (up.error) {
        setAuthError(formatAuthError(up.error));
        return;
      }
      if (!up.data?.session) {
        const signIn = await backend.auth.signIn.email({
          email: demoEmail,
          password: demoPassword,
        });
        if (signIn.error) {
          setAuthError(formatAuthError(signIn.error));
          return;
        }
      }

      const sess = await backend.auth.getSession();
      if (sess.data?.session?.user?.id) {
        await upsertProfile(sess.data.session.user.id, demoName);
      }

      const seeded = await backend.rpc("seed_demo_circle", {
        p_member_name: demoName,
        p_today: getLocalTodayIso(),
      });
      if (seeded.error) {
        setAuthError(
          "Demo account created, but sample circle setup encountered an error. Opening dashboard..."
        );
      }

      router.push("/dashboard");
    } catch {
      setAuthError(
        "Could not launch the interactive demo. Confirm the Amplify backend is reachable."
      );
    } finally {
      setLaunchingDemo(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b border-stone-200/80 bg-white/85 backdrop-blur-sm sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-stone-900">
                CareRelay
              </span>
              <span className="ml-2 hidden sm:inline-block rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 border border-teal-200/80">
                Family Caregiving Safety Ledger
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {signedInUser ? (
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
              >
                Open Care Circle
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLaunchDemo}
                disabled={launchingDemo}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-800 border border-teal-200 hover:bg-teal-100 transition-colors disabled:opacity-60"
              >
                {launchingDemo ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Try Live Demo
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-10 pb-14 lg:pt-14">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            {/* Left Pitch */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/90 px-3.5 py-1.5 text-xs font-semibold text-teal-800">
                <ShieldAlert className="h-3.5 w-3.5 text-teal-700" />
                Built for rotating family caregivers • Powered by AWS Amplify Gen 3
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-stone-900 leading-[1.12]">
                Never wonder{" "}
                <span className="text-teal-700">
                  &ldquo;Did someone already give Dad his 8 AM pill?&rdquo;
                </span>
              </h1>

              <p className="text-base sm:text-lg leading-relaxed text-stone-600 max-w-2xl">
                When siblings and relatives share caregiving for an aging parent,
                critical doses and symptoms get buried in WhatsApp threads.{" "}
                <strong className="text-stone-800">CareRelay</strong> replaces
                guesswork with a PostgreSQL-enforced{" "}
                <strong className="text-stone-800">Double-Dose Guard</strong>,
                calm shift handoffs, caregiver equity tracking, and a one-tap
                read-only Doctor Visit Summary.
              </p>

              {/* Primary CTA Strip */}
              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleLaunchDemo}
                  disabled={launchingDemo}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3.5 text-sm sm:text-base font-bold text-white shadow-sm hover:bg-teal-800 transition-colors disabled:opacity-60"
                >
                  {launchingDemo ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Setting Up Your Private Demo Circle...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-5 w-5" />
                      Launch 1-Click Interactive Demo
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
                {signedInUser && (
                  <button
                    type="button"
                    onClick={() => router.push("/dashboard")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-3.5 text-sm sm:text-base font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    Continue as {signedInUser.name || signedInUser.email}
                  </button>
                )}
              </div>
              <p className="text-xs text-stone-500">
                The 1-Click Demo creates your own isolated, RLS-protected sample
                Care Circle (Ramesh Sharma) with today&rsquo;s 8:00 AM dose
                already logged—ready to test the live Double-Dose Guard in 5
                seconds.
              </p>

              {/* Visual Double-Dose Preview Card */}
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs space-y-3.5">
                <div className="flex items-center justify-between text-xs font-semibold text-stone-500 uppercase tracking-wider">
                  <span>Live Safety Preview</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Database-Enforced Lock
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-stone-900">
                        Amlodipine 5 mg
                      </span>
                      <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[11px] font-semibold text-white">
                        Given
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-stone-600 tabular-nums">
                      08:00 AM • Logged by <strong>Priya</strong> at 8:05 AM
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3.5">
                    <div className="flex items-center gap-1.5 text-rose-700">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-bold uppercase tracking-wide">
                        Double-Dose Blocked
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-rose-900 leading-snug">
                      Arjun tapped 8:00 AM Amlodipine 25m later → PostgreSQL
                      blocked duplicate entry immediately.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Auth Panel */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-7 shadow-sm">
                {checkingSession ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-sm text-stone-500">
                    <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                    Checking sign-in...
                  </div>
                ) : (
                  <>
                    <div className="flex rounded-xl bg-stone-100 p-1 mb-5">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode("signin");
                          setAuthError(null);
                        }}
                        className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${
                          authMode === "signin"
                            ? "bg-white text-stone-900 shadow-xs"
                            : "text-stone-600 hover:text-stone-900"
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode("signup");
                          setAuthError(null);
                        }}
                        className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${
                          authMode === "signup"
                            ? "bg-white text-stone-900 shadow-xs"
                            : "text-stone-600 hover:text-stone-900"
                        }`}
                      >
                        Create Family Account
                      </button>
                    </div>

                    <h2 className="text-xl font-bold text-stone-900">
                      {authMode === "signin"
                        ? "Welcome back to your Care Circle"
                        : "Start a private Care Circle"}
                    </h2>
                    <p className="mt-1 text-sm text-stone-500">
                      {authMode === "signin"
                        ? "Sign in with your family caregiver email and password."
                        : "Create an account to start a circle or join a relative's invite code."}
                    </p>

                    {authError && (
                      <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                        {authError}
                      </div>
                    )}

                    <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
                      {authMode === "signup" && (
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                            Your Name (shown to family on handoffs)
                          </label>
                          <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g., Arjun (Brother)"
                            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                          Email Address
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                          Password{" "}
                          {authMode === "signup" && (
                            <span className="font-normal text-stone-400">
                              (min. 8 characters)
                            </span>
                          )}
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white hover:bg-stone-800 transition-colors disabled:opacity-60"
                      >
                        {submitting && (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        )}
                        {authMode === "signin"
                          ? "Sign In to CareRelay"
                          : "Create Account & Continue"}
                      </button>
                    </form>

                    <div className="mt-5 flex items-start gap-2 rounded-xl bg-stone-50 px-3.5 py-3 text-xs text-stone-600 border border-stone-200/70">
                      <Lock className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                      <span>
                        Protected by{" "}
                        <strong>PostgreSQL Row-Level Security (RLS)</strong>.
                        Only invited members of your Care Circle can read or
                        update family logs.
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 3 Core Pillars */}
        <section className="border-t border-stone-200/80 bg-white py-12">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-stone-200 bg-[#FAF9F6] p-6">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-stone-900">
                  Two-Layer Double-Dose Guard
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">
                  PostgreSQL enforces both scheduled-slot uniqueness and minimum
                  safe hour intervals atomically—showing exactly who gave the
                  pill and when.
                </p>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-[#FAF9F6] p-6">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-stone-900">
                  Calm Shift Handoffs &amp; Care Equity
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">
                  Pass structured shift updates, urgent follow-ups, and vitals
                  between relatives while a 14-day Care Equity view keeps
                  workload visible and fair.
                </p>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-[#FAF9F6] p-6">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <FileHeart className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-stone-900">
                  Zero-Login Clinician Snapshot
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">
                  Generate a time-limited, revocable read-only link or printable
                  PDF showing 14-day adherence and vitals for clinic visits—no
                  account needed for the doctor.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer Disclaimer */}
      <footer className="border-t border-stone-200 bg-[#FAF9F6] py-5">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-500">
          <span>
            CareRelay • Family caregiving coordination log (not medical advice
            or a clinical EHR).
          </span>
          <span>
            Built on AWS Amplify Gen 3 (Next.js + Serverless PostgreSQL 17 +
            RLS)
          </span>
        </div>
      </footer>
    </div>
  );
}
