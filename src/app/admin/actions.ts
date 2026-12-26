"use server";

import { revalidatePath } from "next/cache";
import { readPortfolio } from "@/lib/storage";
import { defaults, SITE_URL } from "@/lib/site";
import { portfolioClient, type Copy } from "./client";

async function authorize(token: string) {
  if (!token || typeof token !== "string") return null;
  const db = portfolioClient(token);
  if (!db) return null;
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return null;
  const { data } = await db.from("portfolio_members").select("role").eq("user_id", user.id).single();
  return data ? { db, role: data.role as "admin" | "editor" | "viewer" } : null;
}

export async function openHub(token: string) {
  const member = await authorize(token);
  if (!member) return null;
  const { data } = await member.db.from("portfolio_seo").select("title,description").eq("path", "/").single();
  if (!data) throw new Error("Missing homepage row");
  return {
    role: member.role,
    copy: { title: data.title?.trim() || defaults.title, description: data.description?.trim() || defaults.description } as Copy,
    property: process.env.GA_PROPERTY_ID || "",
    site: process.env.SEARCH_CONSOLE_SITE_URL || SITE_URL + "/",
  };
}

export async function publish(token: string, copy: Copy | null) {
  const member = await authorize(token);
  if (!member || !["admin", "editor"].includes(member.role)) return false;
  const title = copy?.title?.trim();
  const description = copy?.description?.trim();
  if (copy !== null && (!title || !description || title.length > 120 || description.length > 320)) return false;
  const { error } = await member.db.from("portfolio_seo")
    .update({ title: title ?? null, description: description ?? null })
    .eq("path", "/").select("path").single();
  if (error) return false;
  revalidatePath("/");
  return true;
}

export async function openPortfolio(token: string) {
  const member = await authorize(token);
  if (!member || member.role === "viewer") return null;
  const record = await readPortfolio();
  return record.revision === null ? null : record;
}
