import { it, expect, vi } from "vitest";
import { MockDataProvider } from "./provider";
it("advances the mock pipeline over ten seconds", async () => { vi.useFakeTimers(); try { const p = new MockDataProvider(); const run = await p.triggerPipelineRun({ mode: "all" }); expect(run.status).toBe("queued"); vi.advanceTimersByTime(1000); expect((await p.getPipelineRun(run.id)).status).toBe("running"); vi.advanceTimersByTime(9000); expect((await p.getPipelineRun(run.id)).status).toBe("succeeded"); expect((await p.getPipelineRun(run.id)).finishedAt).toBeTruthy(); } finally { vi.useRealTimers(); } });
