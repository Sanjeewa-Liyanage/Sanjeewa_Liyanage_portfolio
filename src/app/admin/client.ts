import { createClient } from "@supabase/supabase-js";

export function portfolioClient(token?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !URL.canParse(url)) return null;
  return createClient(url, key, {
    auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: false },
    ...(token ? { global: { headers: { Authorization: "Bearer " + token } } } : {}),
  });
}

export type Copy = { title: string; description: string };
