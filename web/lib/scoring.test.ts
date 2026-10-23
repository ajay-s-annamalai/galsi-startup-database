import { describe, expect, it } from "vitest";
import vectors from "../../shared/scoring-vectors.json";
import records from "./data/seed/startups.json";
import { detailSchema } from "./data/validation";
import { DEFAULT_SCORING_SETTINGS as defaults, scoreStartup } from "./scoring";
const asOf=new Date("2026-10-21T00:00:00Z");
function sample(i=0){return detailSchema.parse(records[i]);}
describe("shared scoring",()=>{
 it.each([[0,96.25,"high"],[2,43.75,"low"],[3,31.5,"low"]] as const)("scores fixture %i from hand-calculated factors",(i,total,tier)=>{const s=sample(i);const r=scoreStartup(s,s.contacts,s.matches,defaults,asOf);expect(r.total).toBe(total);expect(r.tier).toBe(tier);expect(r.breakdown.reduce((v,b)=>v+b.contribution,0)).toBeCloseTo(total);});
 it("normalizes weights instead of assuming they sum to 100",()=>{const s=sample();const settings=structuredClone(defaults);for(const k of Object.keys(settings.weights) as (keyof typeof settings.weights)[])settings.weights[k]*=2;expect(scoreStartup(s,s.contacts,s.matches,settings,asOf).total).toBe(96.25);});
 it("uses midpoint for team ranges and founder names for reachability",()=>{const s=sample();s.employeeCountMin=20;s.employeeCountMax=40;s.contacts[0].email=null;const r=scoreStartup(s,s.contacts,s.matches,defaults,asOf);expect(r.breakdown.find(b=>b.factor==="teamSizeFit")?.normalized).toBe(0.6);expect(r.breakdown.find(b=>b.factor==="reachability")?.normalized).toBe(0.5);});
 it("handles funding boundaries using calendar years",()=>{const s=sample();for(const [date,expected] of [["2025-10-21",1],["2025-10-20",0.6],["2024-10-21",0.6],["2024-10-20",0.2]] as const){s.lastFundingDate=date;expect(scoreStartup(s,[],[],defaults,asOf).breakdown.find(b=>b.factor==="fundingRecency")?.normalized).toBe(expected);}});
 it("handles threshold equality and zero weights",()=>{const s=sample();const settings=structuredClone(defaults);settings.tierThresholds.high=96.25;expect(scoreStartup(s,s.contacts,s.matches,settings,asOf).tier).toBe("high");for(const k of Object.keys(settings.weights) as (keyof typeof settings.weights)[])settings.weights[k]=0;expect(()=>scoreStartup(s,[],[],settings,asOf)).toThrow();});
});

it.each(vectors)("parity vector: $name",v=>{const s=detailSchema.parse({...records[v.fixture],...v.patch});const r=scoreStartup(s,s.contacts,s.matches,defaults,new Date(v.asOf));expect(r.total).toBe(v.expectedTotal);expect(r.tier).toBe(v.expectedTier);expect(Object.fromEntries(r.breakdown.map(b=>[b.factor,b.normalized]))).toEqual(v.normalized);});
