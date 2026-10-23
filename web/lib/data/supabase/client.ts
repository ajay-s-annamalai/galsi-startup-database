import "server-only";
import { z } from "zod";
export interface SupabaseConfig { url: string; serviceRoleKey: string }
export class DatabaseError extends Error { constructor(public readonly code: string, message: string) { super(message); } }
/** Small typed PostgREST client; credentials never leave this server-only module. */
export class DatabaseClient {
  private readonly base: string;
  constructor(private readonly config: SupabaseConfig, private readonly request: typeof fetch = fetch) {
    const url = new URL(config.url);
    if (!["https:","http:"].includes(url.protocol) || !config.serviceRoleKey) throw new Error("Invalid Supabase server configuration");
    this.base = `${url.origin}/rest/v1/`;
  }
  async call<T>(path: string, schema: z.ZodType<T>, method = "GET", body?: unknown): Promise<T> {
    let response: Response;
    try { response = await this.request(this.base + path, { method, headers: { apikey:this.config.serviceRoleKey, Authorization:`Bearer ${this.config.serviceRoleKey}`, "Content-Type":"application/json", Prefer:"return=representation" }, ...(body === undefined ? {} : {body:JSON.stringify(body)}), cache:"no-store", signal:AbortSignal.timeout(30000) }); }
    catch { throw new DatabaseError("NETWORK", "Supabase request failed or timed out"); }
    if (!response.ok) { const error = await response.json().catch(() => null) as unknown; const parsed = z.object({code:z.string().optional()}).safeParse(error); throw new DatabaseError(parsed.success ? parsed.data.code ?? String(response.status) : String(response.status), `Database operation failed (${response.status})`); }
    const data: unknown = response.status === 204 ? null : await response.json();
    return schema.parse(toCamel(data));
  }
  rpc<T>(name: string, schema: z.ZodType<T>, body: unknown = {}) { return this.call(`rpc/${name}`,schema,"POST",body); }
}
export { toSnake } from "./keys";
import { toCamel } from "./keys";
