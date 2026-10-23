"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { appPassword, equal, createSession, SESSION_COOKIE, sessionOptions } from "@/lib/auth";
export async function login(form: FormData) { if (!equal(String(form.get("password") ?? ""), appPassword())) redirect("/login?error=1"); (await cookies()).set(SESSION_COOKIE, await createSession(), sessionOptions); const next = String(form.get("next") ?? "/"); redirect(next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/"); }
export async function logout() { (await cookies()).delete(SESSION_COOKIE); redirect("/login"); }
