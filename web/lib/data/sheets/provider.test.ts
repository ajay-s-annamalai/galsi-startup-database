import { describe,expect,it,vi } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
vi.mock('server-only',()=>({}));
import { GoogleSheetsDataProvider } from './provider';
import { GoogleSheetsTransport, parseCsv, type SheetSnapshot, type SheetsTransport } from './transport';
import { COLUMNS, readWorkbook } from './workbook';
const headers=[...Object.values(COLUMNS),'Accelerator','University','Founder Name','Founder Email','Contact Source','Top Tool Match','Top Tool Match Score (0-100)','Top Tool Match Reason','Date Contacted','Meeting Date','Last Funding Amount ($)','Added By'];
function snapshot():SheetSnapshot {
 const record=(fields:Record<string,string>)=>headers.map(h=>fields[h]??'');
 return {sheetId:0,stateSheetId:null,state:{},values:[['Startup','Identity'],headers,
 record({'Startup Name':'Fictional Alpha','Website':'https://alpha.example.com','Domain':'alpha.example.com','Vertical':'Diagnostics','Sub Horizontal':'point-of-care','Stage':'seed','Is Life Sciences?':'TRUE','HQ State':'CA','Outreach Status':'replied','Founder Name':'Fictional Founder','Founder Email':'founder@example.com','Contact Source':'Email correspondence','Accelerator':'Fictional Accelerator','Top Tool Match':'AI Pitch Deck Suite','Top Tool Match Score (0-100)':'80','Notes':'A note','Date Contacted':'2026-10-15','Last Funding Amount ($)':'2000000','Added By':'Original user'}),
 record({'Startup Name':'Fictional Beta','Website':'https://beta.example.com','Is Life Sciences?':'TRUE','Outreach Status':'not_contacted'}),
 record({'Startup Name':'Fictional Cargo','Website':'https://cargo.example.com','Is Life Sciences?':'FALSE','Outreach Status':'contacted'})]};
}
function fixture(){let data=snapshot();const transport:SheetsTransport={read:async()=>structuredClone(data),write:async(before,values,state)=>{expect(before).toEqual(data);data={...data,values:structuredClone(values),state:structuredClone(state),stateSheetId:42};}};return {p:new GoogleSheetsDataProvider({spreadsheetId:'test'},transport),read:()=>structuredClone(data)};}
describe('spreadsheet data provider',()=>{
 it('reads grouped headers, nulls, founder provenance, and live rows',async()=>{const {p}=fixture();const r=await p.listStartups({});expect(r.total).toBe(2);expect(r.items.find(s=>s.name==='Fictional Alpha')?.outreachStatus).toBe('replied');const s=await p.getStartup(r.items.find(s=>s.name==='Fictional Alpha')!.id);expect(s?.contacts[0].sourceUrl).toBe('Email correspondence');expect(s?.matches[0].score).toBe(80);expect(s?.scoreBreakdown).toHaveLength(6);expect((await p.listStartups({lifeSciencesOnly:false})).total).toBe(3);});
 it('filters, searches, sorts, and paginates',async()=>{const {p}=fixture();expect((await p.listStartups({search:'FOUNDER'})).total).toBe(0);expect((await p.listStartups({verticals:['Diagnostics'],states:['CA'],outreachStatuses:['replied']})).total).toBe(1);const page=await p.listStartups({sortBy:'name',sortDirection:'asc',pageSize:1,page:2});expect(page.items[0].name).toBe('Fictional Beta');expect(page.totalPages).toBe(2);expect((await p.listStartups({page:99})).items).toEqual([]);});
 it('persists edits/locks while preserving unmapped cells and row identity',async()=>{const {p,read}=fixture();const s=(await p.listStartups({search:'Alpha'})).items[0];await p.updateStartup(s.id,{name:'Fictional Renamed',notes:'Updated',lat:37.8});expect((await p.getStartup(s.id))?.lockedFields).toEqual(expect.arrayContaining(['name','notes','lat']));expect((await p.getStartup(s.id))?.lat).toBe(37.8);const data=read();expect(data.values[2][headers.indexOf('Date Contacted')]).toBe('2026-10-15');expect(data.values[2][headers.indexOf('Last Funding Amount ($)')]).toBe('2000000');await p.unlockField(s.id,'notes');expect((await p.getStartup(s.id))?.lockedFields).not.toContain('notes');});
 it('validates patches and missing rows',async()=>{const {p}=fixture();expect(await p.getStartup('missing')).toBeNull();await expect(p.updateStartup('missing',{notes:'test'})).rejects.toThrow();const s=(await p.listStartups({})).items[0];await expect(p.updateStartup(s.id,{employeeCountMin:-1})).rejects.toThrow();});
 it('stores catalog and rescoring settings in workbook metadata',async()=>{const {p}=fixture();const settings=await p.getScoringSettings();settings.tierThresholds={high:100,medium:99};await p.updateScoringSettings(settings);expect((await p.listStartups({})).items.every(s=>s.priorityTier==='low')).toBe(true);const tool=await p.upsertTool({name:'Fictional tool',description:'Test',audience:'startup',idealStages:['seed'],idealVerticals:['Diagnostics'],keywords:['assay'],active:true});expect((await p.listTools()).some(t=>t.id===tool.id)).toBe(true);await p.deleteTool(tool.id);expect((await p.listTools()).some(t=>t.id===tool.id)).toBe(false);});
 it('removes deleted tool matches from visible sheet cells',async()=>{const {p}=fixture();const tool=(await p.listTools()).find(t=>t.name==='AI Pitch Deck Suite')!;await p.deleteTool(tool.id);expect((await p.listStartups({search:'Alpha'})).items[0].topToolMatch).toBeNull();});
 it('exports the entire filtered view and escapes spreadsheet formulas',async()=>{const {p}=fixture();const id=(await p.listStartups({search:'Alpha'})).items[0].id;await p.updateStartup(id,{name:'=Fictional, "Alpha"'});const csv=await p.exportStartupsCsv({page:99,pageSize:1});expect(csv).toContain('"\'=Fictional, ""Alpha"""');expect(csv.split('\r\n').filter(Boolean)).toHaveLength(3);});
 it('does not pretend to run an unconfigured scraper',async()=>{const {p}=fixture();await expect(p.triggerPipelineRun({mode:'all'})).rejects.toThrow('not configured');expect(await p.listPipelineRuns()).toEqual([]);});
 it('rejects malformed headers, duplicate identities, and invalid taxonomy',()=>{const a=snapshot();a.values[3]=a.values[2];expect(()=>readWorkbook(a)).toThrow('Duplicate');const b=snapshot();b.values[2][headers.indexOf('Vertical')]='Unknown vertical';expect(()=>readWorkbook(b)).toThrow('Vertical');expect(()=>readWorkbook({...snapshot(),values:[['Invalid']]})).toThrow('worksheet');});
});
describe('Google Sheets transport',()=>{
 it('parses quoted commas, CRLF, and multiline cells',()=>{expect(parseCsv('name,notes\r\n"Fictional, Inc","a\n""quote"""\r\n')).toEqual([['name','notes'],['Fictional, Inc','a\n"quote"']]);expect(()=>parseCsv('"unfinished')).toThrow();});
 it('fails writes clearly without credentials and never pretends to save',async()=>{const request=vi.fn<typeof fetch>().mockResolvedValue(new Response('Startup Name,Website\nFictional,https://example.com'));const t=new GoogleSheetsTransport({spreadsheetId:'sheet'},request);expect((await t.read()).values).toHaveLength(2);await expect(t.write(snapshot(),snapshot().values,{})).rejects.toThrow('read-only');expect(request).toHaveBeenCalledTimes(1);});
 it('rejects login HTML rather than showing an empty database',async()=>{const request=vi.fn<typeof fetch>().mockResolvedValue(new Response('<html>Sign in</html>'));await expect(new GoogleSheetsTransport({spreadsheetId:'sheet'},request).read()).rejects.toThrow('sign-in');});
});

it('authenticates server-side and atomically batches only changed cells with hidden metadata',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const before=snapshot();const changed=structuredClone(before.values);changed[2][headers.indexOf('Notes')]='Changed note';
 const request=vi.fn<typeof fetch>().mockImplementation(async(input)=>{const url=String(input);if(url==='https://oauth2.googleapis.com/token')return Response.json({access_token:'unit-test-token',expires_in:3600});if(url.includes('?fields='))return Response.json({sheets:[{properties:{sheetId:0,title:'Startups'}}]});if(url.includes('/values/'))return Response.json({values:before.values});if(url.endsWith(':batchUpdate'))return Response.json({replies:[]});throw new Error('Unexpected network request');});
 const transport=new GoogleSheetsTransport({spreadsheetId:'test',serviceAccountEmail:'test@example.iam.gserviceaccount.com',privateKey},request);
 await transport.write(before,changed,{test:{value:1}});
 const call=request.mock.calls.find(([input])=>String(input).endsWith(':batchUpdate'))!;
 const body=JSON.parse(String(call[1]?.body)) as {requests:{addSheet?:{properties:{hidden:boolean;title:string}};updateCells?:{start?:{rowIndex:number;columnIndex:number};fields:string}}[]};
 expect(body.requests).toHaveLength(3);expect(body.requests[0].addSheet?.properties).toMatchObject({hidden:true,title:'_GALSI_App'});expect(body.requests[1].updateCells?.start).toMatchObject({rowIndex:2,columnIndex:headers.indexOf('Notes')});expect(body.requests[1].updateCells?.fields).toBe('userEnteredValue');
});

it('imports spreadsheet aliases and local reviewed matches without inventing partial funding dates',()=>{
 const data=snapshot();const row=data.values[2];row[headers.indexOf('Vertical')]='MedTech';row[headers.indexOf('Sub Horizontal')]='Orthopedic infection / anti-infectives';row[headers.indexOf('Stage')]='Seed (extension)';row[headers.indexOf('Last Funding Date')]='2025-05';row[headers.indexOf('Top Tool Match')]='';
 const book=readWorkbook(data,new Date('2026-10-23'),[{startup_name:'Fictional Alpha',top_tool_match:'Vendor Marketplace',top_tool_match_score:82,top_tool_match_reason:'Reviewed reason'}]);
 expect(book.rows[0].detail.vertical).toBe('Med-Tech / Devices');expect(book.rows[0].detail.stage).toBe('seed_extension');expect(book.rows[0].detail.lastFundingDate).toBeNull();expect(book.rows[0].detail.matches[0].score).toBe(82);
});

it('imports updated campaign statuses and mixed sectors without dropping sparse contacts',()=>{
 const data=snapshot();
 const cases=[
  ['Digital Tech','sent','Digital Tech',false],
  ['Other (Environmental)','bounced','Other (Environmental)',false],
  ['MedTech / Digital Health','opened','Med-Tech / Devices',true],
  ['Therapeutics / MedTech','clicked','Therapeutics',true],
  ['Healthcare Services','replied','Digital Health',true],
 ] as const;
 data.values=data.values.slice(0,2);
 for(const [i,[vertical,status]]of cases.entries()){
  const row=headers.map(h=>({'Startup Name':`Sparse company ${i}`,'Vertical':vertical,'Outreach Status':status,'Founder Email':`founder${i}@example.com`})[h]??'');
  data.values.push(row);
 }
 const book=readWorkbook(data);
 expect(book.rows).toHaveLength(cases.length);
 book.rows.forEach(({detail},i)=>{
  expect(detail.vertical).toBe(cases[i][2]);
  expect(detail.isLifeSciences).toBe(cases[i][3]);
  expect(detail.outreachStatus).toBe(cases[i][1]);
  expect(detail.website).toBeNull();
  expect(detail.contacts[0].email).toBe(`founder${i}@example.com`);
  expect(Number.isFinite(detail.priorityScore)).toBe(true);
 });
 // Explicit worksheet flags take precedence over sector inference.
 data.values[2][headers.indexOf('Is Life Sciences?')]='TRUE';
 expect(readWorkbook(data).rows[0].detail.isLifeSciences).toBe(true);
});

it('supports existing workbook scoring metadata after adding sectors',()=>{
 const data=snapshot();
 const settings=readWorkbook(data).settings;
 const {['Digital Tech']:digital,['Other (Environmental)']:environmental,...oldMultipliers}=settings.verticalMultipliers;
 data.state.settings={...settings,verticalMultipliers:oldMultipliers};
 expect(readWorkbook(data).settings.verticalMultipliers['Digital Tech']).toBe(0);
});
