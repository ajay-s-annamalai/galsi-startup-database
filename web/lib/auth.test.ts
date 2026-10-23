import { describe, it, expect, vi, afterEach } from "vitest";
import { createSession, verifySession } from "./auth";
afterEach(() => vi.useRealTimers());
describe("signed sessions", () => {
 it("accepts a valid token and rejects missing or tampered tokens", async () => { const token = await createSession(); expect(await verifySession(token)).toBe(true); expect(await verifySession()).toBe(false); expect(await verifySession(token + "x")).toBe(false); expect(await verifySession("bad")).toBe(false); });
 it("rejects expired sessions", async () => { vi.useFakeTimers(); const token = await createSession(); vi.advanceTimersByTime(8 * 24 * 60 * 60 * 1000); expect(await verifySession(token)).toBe(false); });
});
