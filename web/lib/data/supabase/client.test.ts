import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
vi.mock('server-only',()=>({}));
import { DatabaseClient } from './client';
import { toCamel } from './keys';
const config={url:'https://test.supabase.co',serviceRoleKey:'test-server-secret'};
describe('server database boundary',()=>{
 it('does not disclose database response details or service keys in errors',async()=>{
  const request=vi.fn<typeof fetch>().mockResolvedValue(Response.json({code:'23505',message:'sensitive row value',details:'test-server-secret'},{status:409}));
  const db=new DatabaseClient(config,request);
  await expect(db.call('startups',z.unknown())).rejects.toThrow('Database operation failed (409)');
  expect(request.mock.calls[0][1]?.cache).toBe('no-store');
 });
 it('rejects malformed successful responses rather than trusting database JSON',async()=>{
  const request=vi.fn<typeof fetch>().mockResolvedValue(Response.json({id:123}));
  await expect(new DatabaseClient(config,request).call('tools',z.array(z.object({id:z.string()})))).rejects.toThrow();
 });
 it('maps SQL fields without rewriting arbitrary JSON keys',()=>{
  expect(toCamel({hq_city:'Boston',per_source_counts:{'source_one':3},settings:{weights:{stageFit:30}},errors:[{sourceId:'source_one',message:'test'}]})).toEqual({hqCity:'Boston',perSourceCounts:{'source_one':3},settings:{weights:{stageFit:30}},errors:[{sourceId:'source_one',message:'test'}]});
 });
});
