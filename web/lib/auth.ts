export const SESSION_COOKIE = "galsi_session";
const TTL = 60 * 60 * 24 * 7;
function secret() { const value = process.env.SESSION_SECRET || process.env.AUTH_SECRET; if (process.env.NODE_ENV === "production" && (!value || value.length < 32)) throw new Error("Set SESSION_SECRET (or AUTH_SECRET) to at least 32 characters in production"); return value || "galsi-local-development-secret-only"; }
export function appPassword() { const value = process.env.APP_PASSWORD; if (process.env.NODE_ENV === "production" && !value) throw new Error("Set APP_PASSWORD in production"); return value || "dev"; }
async function sign(payload: string) { const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)); return Array.from(new Uint8Array(signature), b => b.toString(16).padStart(2, "0")).join(""); }
export function equal(a: string, b: string) { let diff = a.length ^ b.length; for (let i = 0; i < Math.max(a.length,b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return diff === 0; }
export async function createSession() { const payload = `${Math.floor(Date.now()/1000) + TTL}.${crypto.randomUUID()}`; return `${payload}.${await sign(payload)}`; }
export async function verifySession(token?: string) { if (!token) return false; const parts = token.split("."); if (parts.length !== 3 || !Number.isFinite(Number(parts[0])) || Number(parts[0]) <= Date.now()/1000) return false; return equal(parts[2], await sign(`${parts[0]}.${parts[1]}`)); }
export const sessionOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: TTL };
