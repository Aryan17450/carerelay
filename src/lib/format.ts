export function getLocalTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatSlotTime(slotTime: string): string {
  const [hourStr, minStr] = slotTime.split(":");
  const hour = Number(hourStr);
  if (Number.isNaN(hour)) return slotTime;
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${minStr ?? "00"} ${suffix}`;
}

export function getTimePeriod(
  slotTime: string
): "Morning" | "Afternoon" | "Evening" | "Bedtime" {
  const hour = Number(slotTime.split(":")[0]);
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  if (hour < 21) return "Evening";
  return "Bedtime";
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "yesterday";
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatAuthError(
  error: { code?: string; status?: number; message?: string } | null | undefined
): string {
  if (!error) return "Something went wrong. Please try again.";
  if (error.status === 0) {
    return "Cannot reach the CareRelay backend right now. Confirm `aws amplifygen3 local run` is active or check your internet connection.";
  }
  switch (error.code) {
    case "PASSWORD_TOO_SHORT":
      return "Password must be at least 8 characters long.";
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email or password does not match our records.";
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Try signing in instead.";
    default:
      return "Could not complete that request. Please double-check your details and try again.";
  }
}

export function randomTokenHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}
