'use server';
import { cookies } from 'next/headers';
import { getDataProvider } from '@/lib/data';
import { SESSION_COOKIE,verifySession } from '@/lib/auth';
export async function getStartupDetail(id:string){
 if(!await verifySession((await cookies()).get(SESSION_COOKIE)?.value))throw new Error('Your session expired. Sign in again.');
 return getDataProvider().getStartup(id);
}
