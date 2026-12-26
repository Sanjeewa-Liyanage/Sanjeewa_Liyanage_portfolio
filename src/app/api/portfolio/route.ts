import { revalidatePath } from "next/cache";
import { portfolioClient } from "@/app/admin/client";
import { portfolioSchema } from "@/lib/portfolio";

export async function PUT(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return new Response("Sign in to the Marketing Hub.", { status: 401 });
  const db = portfolioClient(token);
  if (!db) return new Response("Supabase is not configured.", { status: 503 });
  const body = await request.json().catch(() => null);
  const parsed = portfolioSchema.safeParse(body?.content);
  if (!parsed.success || !Number.isSafeInteger(body?.revision)) {
    return new Response("Invalid portfolio or missing revision.", { status: 400 });
  }
  // Postgres checks the caller's membership and revision in the same update.
  const { data, error, status } = await db.from("portfolio_content")
    .update({ content: parsed.data, revision: body.revision + 1 })
    .eq("id", 1).eq("revision", body.revision).select("revision").maybeSingle();
  if (error) return new Response("Save failed. Check your session and database setup.", {
    status: status === 401 || status === 403 ? status : 503,
  });
  if (!data) return new Response("Access denied or content changed. Export your draft, then reload and sign in again.", { status: 409 });
  revalidatePath("/");
  revalidatePath("/[category]/[slug]", "page");
  revalidatePath("/sitemap.xml");
  return Response.json(data);
}
