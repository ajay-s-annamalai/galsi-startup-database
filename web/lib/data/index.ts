import "server-only";
import type { DataProvider } from "./provider";
import { MockDataProvider } from "./mock/provider";
import { SupabaseDataProvider } from "./supabase/provider";
import { GoogleSheetsDataProvider } from "./sheets/provider";
const state=globalThis as typeof globalThis & {galsiProviders?:Map<string,DataProvider>};
export function getDataProvider(): DataProvider {
 const name=process.env.DATA_PROVIDER??"mock";
 const providers=state.galsiProviders??=new Map();
 if(name!=="mock"&&name!=="supabase"&&name!=="sheets")throw new Error(`Unsupported DATA_PROVIDER: ${name}`);
 if(!providers.has(name)) {
  if(name==="mock")providers.set(name,new MockDataProvider());
  else if(name==="sheets") {
   const spreadsheetId=process.env.GOOGLE_SHEET_ID;if(!spreadsheetId)throw new Error("Set GOOGLE_SHEET_ID for the Google Sheets backend");
   const rawGid=process.env.GOOGLE_SHEET_GID;const gid=rawGid?Number(rawGid):undefined;if(gid!==undefined&&(!Number.isInteger(gid)||gid<0))throw new Error("Invalid GOOGLE_SHEET_GID");
   providers.set(name,new GoogleSheetsDataProvider({spreadsheetId,gid,serviceAccountEmail:process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,privateKey:process.env.GOOGLE_PRIVATE_KEY}));
  }
  else {const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const serviceRoleKey=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!serviceRoleKey)throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY server-side");providers.set(name,new SupabaseDataProvider({url,serviceRoleKey}));}
 }
 return providers.get(name)!;
}
