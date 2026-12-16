// Tanggal jatuh tempo disimpan sebagai "YYYY-MM-DD" (tanpa zona waktu),
// jadi dibandingkan dengan tanggal lokal browser, bukan UTC.

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function todayISO(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return todayISO(new Date(y, m - 1, d + days));
}

export type DueStatus = "overdue" | "today" | "tomorrow" | "upcoming";

export function dueStatus(dueDate: string, now = new Date()): DueStatus {
  const today = todayISO(now);
  if (dueDate < today) return "overdue";
  if (dueDate === today) return "today";
  if (dueDate === addDaysISO(today, 1)) return "tomorrow";
  return "upcoming";
}

/** Tampilan tanggal ala Indonesia, contoh "20 Des 2026". */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(y, m - 1, d),
  );
}
