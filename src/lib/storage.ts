import fallback from "../../data/portfolio.json";
import { portfolioClient } from "@/app/admin/client";
import { portfolioSchema } from "./portfolio";

const local = portfolioSchema.parse(fallback);

export async function readPortfolio() {
  try {
    const db = portfolioClient();
    if (db) {
      const { data, error } = await db.from("portfolio_content")
        .select("content,revision").eq("id", 1)
        .abortSignal(AbortSignal.timeout(3500)).maybeSingle();
      if (!error && data) {
        if (data.content === null) return { content: local, revision: data.revision, source: "JSON" };
        const parsed = portfolioSchema.safeParse(data.content);
        if (parsed.success) return { content: parsed.data, revision: data.revision, source: "Supabase" };
      }
      console.warn("Portfolio record missing, invalid or unavailable. Using bundled JSON.");
    }
  } catch {
    console.warn("Portfolio request failed. Using bundled JSON.");
  }
  // No trusted revision means the fallback must never be written over a live record.
  return { content: local, revision: null, source: "JSON" };
}
