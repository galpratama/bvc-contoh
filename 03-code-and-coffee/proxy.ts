import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  // Hanya admin yang butuh session. Halaman publik tidak dilewatkan proxy
  // supaya pembaca tidak menunggu pengecekan auth di setiap request.
  matcher: ["/admin", "/admin/:path*"],
};
