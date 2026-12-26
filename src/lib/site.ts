import { cache } from "react";
import { createClient } from "@supabase/supabase-js";

export const SITE_URL = new URL(
  process.env.SITE_URL || "https://sanjeewa.sancoresystems.com"
).origin;

export const SITE_NAME = "Sanjeewa Liyanage Portfolio";

export const defaults = {
  title: "Sanjeewa Liyanage | Full-Stack Developer in Sri Lanka",
  description: "Explore Sanjeewa Liyanage’s full-stack projects, work experience and skills in Next.js, NestJS, Laravel and Java. Get in touch about a project.",
};

export const getHomeSeo = cache(async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return defaults;

  try {
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client
      .from("portfolio_seo")
      .select("title,description")
      .eq("path", "/")
      .abortSignal(AbortSignal.timeout(3000))
      .maybeSingle();
    if (error) throw error;
    return {
      title: data?.title?.trim() || defaults.title,
      description: data?.description?.trim() || defaults.description,
    };
  } catch {
    console.warn("Supabase portfolio_seo unavailable. Using default homepage metadata.");
    return defaults;
  }
});
