import { NextRequest } from 'next/server';
import { getDataProvider } from '@/lib/data';
import { parseStartupParams } from '@/lib/startup-query';
export async function GET(request:NextRequest){
 try {const csv=await getDataProvider().exportStartupsCsv(parseStartupParams(request.nextUrl.searchParams));return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="galsi-startups.csv"','Cache-Control':'no-store'}});}
 catch{return new Response('Export could not be completed. Please try again.',{status:503});}
}
