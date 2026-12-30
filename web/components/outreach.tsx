"use client";
import "@fontsource-variable/open-sans/index.css";
import "./outreach.css";

import { nextStep, stepReasons } from "@/lib/outreach";
import { useState, useRef, useMemo } from "react";
import { ChevronLeft, ChevronRight, Download, Search, ArrowUpDown, Building2, Layers, Network, UsersRound, PanelLeft, FileSpreadsheet, LayoutGrid, Reply, MailWarning, MailSearch, UserSearch, CheckCircle2, X, ChevronDown, ArrowUp, ArrowDown } from "lucide-react";

type Row = Record<string, string>;
const pageSize = 25;
const step = "Next step";
const filters = ["Vertical", "Accelerator / Source", step];

function download(rows: Row[]) {
  const fields = Object.keys(rows[0]);
  const csv = [fields, ...rows.map(row => fields.map(key => row[key]))]
    .map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv + "\r\n"], { type: "text/csv;charset=utf-8" }));
  link.download = "GALSI Contacts.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function Outreach({rows}: {rows: Row[]}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Row>({});
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState({key:"", direction:1});
  const steps = useMemo(() => new Map(rows.map(row => [row, nextStep(row)])), [rows]);
  const valueOf = (row: Row, field: string) => field === step ? steps.get(row)! : row[field].trim();
  const columns = [...Object.keys(rows[0] ?? {}).filter(k => k !== "Email Status" && k !== step), step];
  const query = search.trim().toLowerCase();
  const matches = rows.filter(row => filters.every(k => !selected[k] || valueOf(row,k) === selected[k])
    && columns.some(k => valueOf(row,k).toLowerCase().includes(query)));
  const {key, direction} = sort;
  if (key) matches.sort((a,b) => direction * valueOf(a,key).localeCompare(valueOf(b,key), undefined, {numeric:true}));
  const start = page * pageSize;
  const choices = (k:string) => Array.from(new Set(rows.map(r => valueOf(r,k)).filter(Boolean))).sort();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [detail, setDetail] = useState<Row>({});
  const dialog = useRef<HTMLDialogElement>(null);
  const source = "Accelerator / Source";
  const contact = "Contact Name(s)";
  const email = "Email(s)";
  const actions = Object.keys(stepReasons);
  const icons = [Reply,MailWarning,MailSearch,UserSearch,CheckCircle2];
  const metrics = [
    {label:"Company records", count:rows.length, Icon:Building2},
    {label:"Industry sectors", count:choices("Vertical").length, Icon:Layers},
    {label:"Sources", count:new Set(rows.map(r => r[source].trim())).size, Icon:Network}
  ];
  function reset() {
    setSelected({}); setSearch(""); setPage(0); setMobile(false);
  }
  function show(row:Row) {
    setDetail(row); dialog.current?.showModal();
  }
  function changeSort(field:string) {
    setSort({key:field,direction:key === field ? -direction : 1}); setPage(0);
  }
  return <div className={"contacts-app"+(collapsed?" minimized":"")+(mobile?" menu-open":"")} onKeyDown={e=>{if(e.key==="Escape") setMobile(false)}}>
    {mobile && <button className="shade" aria-label="Close menu" onClick={()=>setMobile(false)}/>}
    <aside>
      <div className="wordmark">
        <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
          {Array.from({length:25},(_,i)=>{
            const x=i%5,y=Math.floor(i/5);
            return Math.hypot(x-2,y-2)<2.5 && <rect key={i} x={x*8+0.6} y={y*8+0.6} width="6.8" height="6.8" rx="1.6" fill={["#68abff","#3476ec","#a2d5ff","#1750b7"][(x*3+y*2)%4]}/>;
          })}
        </svg>
        <div>GALSI<small>FOR STARTUPS</small></div><b>BETA</b>
        <button className="mobile-only" aria-label="Close navigation" onClick={()=>setMobile(false)}><X/></button>
      </div>
      <div className="workspace-name"><Building2 size={18}/>Galsi Workspace</div>
      <h3>Outreach</h3>
      <button className="nav-row" aria-pressed={!selected[step]} onClick={reset}><LayoutGrid/>All contacts<span>{rows.length}</span></button>
      <h3>Next step</h3>
      {actions.map((v,i)=>{
        const Icon=icons[i];
        return <button key={v} className="nav-row" aria-pressed={selected[step]===v} onClick={()=>{setPage(0);setMobile(false);setSelected({...selected,[step]:v})}}>
          <Icon/>{v}<span>{rows.filter(r=>valueOf(r,step)===v).length}</span>
        </button>
      })}
      <div className="local-file"><FileSpreadsheet/><div>Outreach CSV<small>Source snapshot</small></div></div>
    </aside>
    <div className="contacts-body">
      <header>
        <button aria-label="Toggle sidebar" className="desktop-only" onClick={()=>setCollapsed(!collapsed)}><PanelLeft/></button>
        <button aria-label="Open navigation" className="mobile-only" onClick={()=>setMobile(true)}><PanelLeft/></button>
        <strong>Contact directory</strong>
        <button className="export" disabled={!matches.length} onClick={()=>download(matches)}><Download size={17}/>Export CSV</button>
      </header>
      <main>
        <div className="intro"><span><UsersRound size={30}/></span><h1>Founder Contacts</h1>
          <p>Review replies, check email addresses and fill in missing contact details.</p></div>
        <div className="stats">{metrics.map(({label,count,Icon})=><div key={label}><span><Icon/></span><div><strong>{count}</strong>{label}</div></div>)}</div>
        <section>
          <div className="directory-title"><h2>Contact list</h2><span>{matches.length}</span>
            {(search || Object.values(selected).some(Boolean)) && <button onClick={reset}>Clear filters</button>}
          </div>
          <div className="controls">
            <label><Search size={18}/><input type="search" aria-label="Search contacts" placeholder="Search companies, names or emails" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/></label>
            {filters.map((field,i)=><label key={field}>
              <select aria-label={field} value={selected[field]??""} onChange={e=>{setSelected({...selected,[field]:e.target.value});setPage(0)}}>
                <option value="">{["All sectors","All sources","All steps"][i]}</option>
                {choices(field).map(v=><option key={v}>{v}</option>)}
              </select><ChevronDown size={15}/>
            </label>)}
          </div>
          <div className="list-head">
            {["Company",contact,source,step].map((field,i)=>{
              const Icon=key!==field?ArrowUpDown:direction===1?ArrowUp:ArrowDown;
              return <button key={field} onClick={()=>changeSort(field)}>{["Company","Contact","Accelerator / Source","Next step"][i]}<Icon size={13}/></button>
            })}
            <label title="Sort by any field"><ArrowUpDown size={16}/><select aria-label="Sort by column" value={key?key+direction:""} onChange={e=>{const [field,d]=JSON.parse(e.target.selectedOptions[0].dataset.sort!);setSort({key:field,direction:d});setPage(0)}}>
              <option value="" data-sort='["",1]'>Original order</option>
              {columns.flatMap(k=>[1,-1].map(d=><option key={k+d} value={k+d} data-sort={JSON.stringify([k,d])}>{k} {d===1?"↑":"↓"}</option>))}
            </select></label>
          </div>
          {matches.slice(start,start+pageSize).map((r,i)=><button key={start+i} className="contact-row" onClick={()=>show(r)}>
            <span><strong>{r.Company}</strong><small>{r.Vertical || r.Type}</small></span>
            <span><b>{r[contact]||"—"}</b><small>{r[email]}</small></span>
            <span>{r[source]}</span>
            <span><em data-step={valueOf(r,step)}>{valueOf(r,step)}</em></span>
            <ChevronRight size={17}/>
          </button>)}
          {!matches.length && <p className="no-results">No contacts match these filters.</p>}
          <footer>{matches.length?start+1:0}–{Math.min(start+pageSize,matches.length)} of {matches.length}
            <button aria-label="Previous page" disabled={!page} onClick={()=>setPage(page-1)}><ChevronLeft/></button>{page+1}
            <button aria-label="Next page" disabled={start+pageSize>=matches.length} onClick={()=>setPage(page+1)}><ChevronRight/></button>
          </footer>
        </section>
      </main>
    </div>
    <dialog aria-label="Contact details" ref={dialog} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <article><button aria-label="Close details" onClick={()=>dialog.current?.close()}><X/></button>
        <h2>{detail.Company}</h2><dl>{columns.filter(k=>k!=="Company").map(k=><div key={k}><dt>{k}</dt><dd>{k === step && detail.Company ? <><strong>{steps.get(detail)}</strong><p>{stepReasons[steps.get(detail)!]}</p></> : detail[k]||"—"}</dd></div>)}</dl>
      </article>
    </dialog>
  </div>;
}
