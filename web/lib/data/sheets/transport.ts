import "server-only";
import { createSign } from "node:crypto";
import { z } from "zod";
export interface SheetsConfig { spreadsheetId:string; gid?:number; serviceAccountEmail?:string; privateKey?:string }
export interface SheetSnapshot { values:string[][]; sheetId:number; stateSheetId:number|null; state:Record<string,unknown> }
export interface SheetsTransport { read():Promise<SheetSnapshot>; write(before:SheetSnapshot,values:string[][],state:Record<string,unknown>):Promise<void> }
export const STATE_TAB="_GALSI_App";
const sheetsSchema=z.object({sheets:z.array(z.object({properties:z.object({sheetId:z.number(),title:z.string()})}))});
const valuesSchema=z.object({values:z.array(z.array(z.union([z.string(),z.number(),z.boolean()]))).optional()});
/** RFC 4180 reader, including multiline cells and escaped quotation marks. */
export function parseCsv(csv:string):string[][] {
 const rows:string[][]=[];let row:string[]=[];let cell="";let quoted=false;
 for(let i=0;i<csv.length;i++) {const c=csv[i];if(c==='"'){if(quoted&&csv[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n'||c==='\r')){row.push(cell);cell="";if(c!==','){rows.push(row);row=[];if(c==='\r'&&csv[i+1]==='\n')i++;}}else cell+=c;}
 if(quoted)throw new Error("Malformed spreadsheet CSV");if(cell||row.length){row.push(cell);rows.push(row);}if(rows[0]?.[0])rows[0][0]=rows[0][0].replace(/^\uFEFF/,"");return rows;
}
export class GoogleSheetsTransport implements SheetsTransport {
 private token:{value:string;expires:number}|null=null;
 private readonly base:string;
 constructor(private config:SheetsConfig,private request:typeof fetch=fetch){if(!/^[a-zA-Z0-9_-]+$/.test(config.spreadsheetId))throw new Error("Invalid spreadsheet ID");this.base=`https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}`;}
 private async accessToken(){
  if(this.token&&this.token.expires>Date.now()+60000)return this.token.value;
  if(!this.config.serviceAccountEmail||!this.config.privateKey)throw new Error("Spreadsheet is read-only. Set GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY, then share the sheet with that account as Editor.");
  const now=Math.floor(Date.now()/1000);const b64=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString("base64url");
  const payload=`${b64({alg:"RS256",typ:"JWT"})}.${b64({iss:this.config.serviceAccountEmail,scope:"https://www.googleapis.com/auth/spreadsheets",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600})}`;
  let signature:string;try{signature=createSign("RSA-SHA256").update(payload).sign(this.config.privateKey.replaceAll('\\n','\n'),"base64url");}catch{throw new Error("Invalid Google service-account private key");}
  const response=await this.request("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:`${payload}.${signature}`}),cache:"no-store",signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new Error(`Google authentication failed (${response.status})`);
  const result=z.object({access_token:z.string(),expires_in:z.number()}).parse(await response.json());this.token={value:result.access_token,expires:Date.now()+result.expires_in*1000};return this.token.value;
 }
 private async api(path:string,method="GET",body?:unknown):Promise<unknown>{const token=await this.accessToken();const r=await this.request(this.base+path,{method,headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:"no-store",signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error(`Google Sheets request failed (${r.status}); check API access and spreadsheet sharing`);return r.json();}
 async read():Promise<SheetSnapshot>{
  if(!this.config.serviceAccountEmail&&!this.config.privateKey){const r=await this.request(`https://docs.google.com/spreadsheets/d/${this.config.spreadsheetId}/export?format=csv${this.config.gid===undefined?"":`&gid=${this.config.gid}`}`,{cache:"no-store",signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error(`Cannot read spreadsheet (${r.status})`);const text=await r.text();if(/^\s*</.test(text))throw new Error("Spreadsheet returned a sign-in page instead of CSV");return {values:parseCsv(text),sheetId:this.config.gid??0,stateSheetId:null,state:{}};}
  const meta=sheetsSchema.parse(await this.api("?fields=sheets.properties"));const main=this.config.gid===undefined?meta.sheets.find(s=>s.properties.title!==STATE_TAB):meta.sheets.find(s=>s.properties.sheetId===this.config.gid);if(!main)throw new Error("Startup worksheet not found");
  const stateTab=meta.sheets.find(s=>s.properties.title===STATE_TAB);
  const get=async(title:string)=>valuesSchema.parse(await this.api(`/values/${encodeURIComponent("'"+title.replaceAll("'","''")+"'")}?valueRenderOption=FORMATTED_VALUE`)).values?.map(r=>r.map(String))??[];
  const [values,stateRows]=await Promise.all([get(main.properties.title),stateTab?get(STATE_TAB):Promise.resolve([])]);
  const state:Record<string,unknown>={};for(const [key,value]of stateRows.slice(1)){if(key&&value){try{state[key]=JSON.parse(value) as unknown;}catch{throw new Error(`Invalid GALSI metadata for ${key}`);}}}
  return {values,sheetId:main.properties.sheetId,stateSheetId:stateTab?.properties.sheetId??null,state};
 }
 async write(before:SheetSnapshot,values:string[][],state:Record<string,unknown>){
  await this.accessToken();
  // Best-effort conflict detection. Google Sheets has no compare-and-swap transaction.
  const current=await this.read();if(JSON.stringify(current.values)!==JSON.stringify(before.values)||JSON.stringify(current.state)!==JSON.stringify(before.state))throw new Error("Spreadsheet changed while editing; retry your change");
  const requests:unknown[]=[];
  for(let r=0;r<values.length;r++)for(let c=0;c<values[r].length;c++){if(values[r][c]!==before.values[r]?.[c])requests.push({updateCells:{start:{sheetId:before.sheetId,rowIndex:r,columnIndex:c},rows:[{values:[{userEnteredValue:{stringValue:values[r][c]}}]}],fields:"userEnteredValue"}});}
  const stateId=before.stateSheetId??Math.floor(Math.random()*1000000000+1000000000);
  if(before.stateSheetId===null)requests.unshift({addSheet:{properties:{sheetId:stateId,title:STATE_TAB,hidden:true,gridProperties:{rowCount:1000,columnCount:2}}}});
  const stateRows=[["key","json"],...Object.entries(state).map(([key,value])=>{const json=JSON.stringify(value);if(json.length>45000)throw new Error("GALSI metadata entry is too large for a sheet cell");return [key,json];})];
  if(stateRows.length>1000)requests.push({updateSheetProperties:{properties:{sheetId:stateId,gridProperties:{rowCount:stateRows.length}},fields:"gridProperties.rowCount"}});
  requests.push({updateCells:{range:{sheetId:stateId,startRowIndex:0,startColumnIndex:0,endColumnIndex:2},rows:stateRows.map(row=>({values:row.map(v=>({userEnteredValue:{stringValue:v}}))})),fields:"userEnteredValue"}});
  await this.api(":batchUpdate","POST",{requests});
 }
}
