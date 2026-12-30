import { readFile } from 'node:fs/promises';
import { readOutreach } from '@/lib/outreach';
import { Outreach } from '@/components/outreach';
import { getDataProvider } from '@/lib/data';
import { parseStartupParams } from '@/lib/startup-query';
import { StartupDirectory } from '@/components/startups/directory';
import { ArrowUpRight, Database, FlaskConical } from 'lucide-react';
export const dynamic='force-dynamic';
export default async function Home({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const raw=await searchParams;const params=new URLSearchParams();for(const [key,value]of Object.entries(raw))if(typeof value==='string')params.set(key,value);
 const path = process.env.OUTREACH_CSV;
 if (path) return <Outreach rows={readOutreach(await readFile(path, 'utf8'))}/>;
 const mode = process.env.DATA_PROVIDER ?? 'mock';
 const {page, filters, total} = await loadDirectory(params);
 const sheetUrl=mode==='sheets'&&process.env.GOOGLE_SHEET_ID?`https://docs.google.com/spreadsheets/d/${encodeURIComponent(process.env.GOOGLE_SHEET_ID)}/edit`:null;
 return <div className="workspace"><aside className="sidebar"><a href="/" className="brand"><span className="brand-mark"><FlaskConical size={21}/></span>GALSI<span className="brand-period">.</span></a><div className="sidebar-label">WORKSPACE</div><a className="nav-active" href="/" aria-current="page"><Database size={17}/>Customer dashboard<span className="nav-count">{total.total}</span></a><div className="sidebar-note"><div className="sidebar-note-icon"><FlaskConical size={20}/></div><strong>Science meets opportunity.</strong><p>Your customer information, in one place.</p></div><div className="sidebar-bottom"><FlaskConical size={15}/><span>GALSI network</span></div></aside>
 <div className="workspace-main"><header className="topbar"><span>Workspace <span className="breadcrumb-slash">/</span> <strong>Customer dashboard</strong></span><div className="topbar-right"><span className="live-dot"/> {mode==='sheets'?'Connected to Google Sheets':mode==='supabase'?'Connected to Supabase':'Mock data mode'}<span className="avatar-user">G</span></div></header>
 <main className="directory-main"><div className="page-heading"><div><p className="eyebrow">THE GALSI NETWORK</p><h1>Customer dashboard<span>.</span></h1><p className="page-description">Explore company profiles, people, and the science behind your customers.</p></div>{sheetUrl&&<a className="sheet-link" href={sheetUrl} target="_blank" rel="noreferrer">Open spreadsheet <ArrowUpRight size={16}/></a>}</div>
 <div className="overview-grid"><div className="overview-card"><span className="metric-label">Customer records</span><div className="metric-line"><strong>{total.total.toLocaleString()}</strong><span className="metric-icon mint"><Database size={21}/></span></div><p>Companies in your directory</p></div><div className="overview-card"><span className="metric-label">Industry sectors</span><div className="metric-line"><strong>{filters.verticals.length}</strong><span className="metric-icon amber"><FlaskConical size={21}/></span></div><p>Across the customer network</p></div><div className="overview-card"><span className="metric-label">Accelerators</span><div className="metric-line"><strong>{filters.sources.length}</strong><span className="metric-icon lavender">◎</span></div><p>Represented in the customer directory</p></div></div>
 <StartupDirectory page={page} filters={filters}/>
 <footer className="directory-footer"><span><span className="live-dot"/>{mode==='sheets'?'Live spreadsheet data':mode==='supabase'?'Supabase data':'Mock data mode'}<span className="footer-separator">·</span>Customer information</span><span>Built for better connections.</span></footer></main></div></div>;
}

async function loadDirectory(params: URLSearchParams) {
 const provider = getDataProvider();
 const [page, filters, total] = await Promise.all([
   provider.listStartups(parseStartupParams(params)),
   provider.getFilterOptions(),
   provider.listStartups({lifeSciencesOnly:false, pageSize:1})
 ]);
 return {page, filters, total};
}
