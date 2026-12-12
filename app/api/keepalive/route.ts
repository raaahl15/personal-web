import { createPublicClient } from "@/lib/supabase/public";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Keepalive Supabase (K-44): dipanggil Vercel Cron (lihat vercel.json) agar project Supabase
 * paket Free tidak di-pause karena ±7 hari tanpa aktivitas database.
 * Hanya membaca 1 baris project publik (RLS is_public = true) lewat kunci publik; tidak menulis apa pun.
 * Kalau env CRON_SECRET diisi di Vercel, hanya panggilan dengan header Authorization yang cocok
 * (dikirim otomatis oleh Vercel Cron) yang dilayani.
 */
export async function GET(request: Request) {
  // Membaca request.headers juga membuat handler ini selalu jalan per request (tidak di-prerender).
  const auth = request.headers.get("authorization");
  const secret = process.env.CRON_SECRET;
  if (secret && auth !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  if (!isSupabaseConfigured) {
    return Response.json({ ok: false, error: "supabase_not_configured" }, { status: 500 });
  }

  const { error } = await createPublicClient()
    .from("projects")
    .select("slug")
    .eq("is_public", true)
    .limit(1);

  if (error) {
    return Response.json({ ok: false, error: error.message }, { status: 502 });
  }
  return Response.json({ ok: true, at: new Date().toISOString() });
}
