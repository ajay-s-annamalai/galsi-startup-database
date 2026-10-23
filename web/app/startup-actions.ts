'use server';
import { getDataProvider } from '@/lib/data';
export async function getStartupDetail(id:string){
 return getDataProvider().getStartup(id);
}
