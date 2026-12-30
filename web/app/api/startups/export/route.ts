import { contactsCsv } from '@/lib/contact-columns';
import { readOutreach } from '@/lib/outreach';
import { outreachCsv } from '@/lib/outreach-source';
import { NextRequest } from 'next/server';
import { getDataProvider } from '@/lib/data';
import { parseStartupParams } from '@/lib/startup-query';
export async function GET(request:NextRequest){
 try {
  const outreach = await outreachCsv();
  if (outreach !== null) return new Response(contactsCsv(readOutreach(outreach)), {headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="GALSI Contacts.csv"',
    'Cache-Control': 'no-store'
  }});
  const provider=getDataProvider();const query=parseStartupParams(request.nextUrl.searchParams);
  const rows=[];
  for(let page=1;;page++){
   const batch=await provider.listStartups({...query,page,pageSize:100});
   rows.push(...batch.items);
   if(page>=batch.totalPages)break;
  }
  const cell=(value:unknown)=>{let s=value==null?'':String(value);if(/^\s*[=+@-]/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;};
  const csv=[['Company','Website','Sector','Description','Funding stage','City','State','Country','Contact name','Contact email','Programs'],...rows.map(s=>[s.name,s.website,s.vertical,s.descriptionShort,s.stage,s.hqCity,s.hqState,s.hqCountry,s.primaryFounder?.name,s.primaryFounder?.email,s.sources.map(source=>source.sourceName).join('; ')])].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
  return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="galsi-customers.csv"','Cache-Control':'no-store'}});
 }
 catch{return new Response('Export could not be completed. Please try again.',{status:503});}
}
