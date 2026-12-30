"use client";
import "@fontsource-variable/open-sans/index.css";
import "./outreach.css";
import { useState, useEffect, useRef } from "react";
import { ArrowUpDown, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Download, Layers3, Mail, Search, UserRound, X, Building2, ArrowUpRight } from "lucide-react";
import { columns, contactsCsv, type Contact, type Field } from "@/lib/contact-columns";

const pageSize = 24;
const filters = ["Vertical", "Accelerator / Source"] as const;

function download(rows: Contact[]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([contactsCsv(rows)], {type:"text/csv;charset=utf-8"}));
  link.download = "GALSI Contacts.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const source = "Accelerator / Source";
const email = "Email(s)";
const names = "Contact Name(s)";
const storageKey = "galsi.savedCompanies.v1";
const identity = (row: Contact) => JSON.stringify([row.Company, row[source], row[email]]);
const addresses = (row: Contact) => row[email].split(/[,;\n]/).map(s=>s.trim()).filter(Boolean);

function Wave() {
  return <svg className="contact-wave" aria-hidden="true" viewBox="0 0 960 190" preserveAspectRatio="none">
    <defs><linearGradient id="strand"><stop stopColor="#688bea" stopOpacity="0"/><stop offset=".45" stopColor="#6591fa"/><stop offset=".8" stopColor="#9384ed"/><stop offset="1" stopColor="#6591fa" stopOpacity="0"/></linearGradient></defs>
    {Array.from({length:32},(_,i)=><path key={i} fill="none" stroke="url(#strand)" strokeWidth="1.15" opacity=".42"
      d={`M0 ${66+i*3} C220 ${190-i*5} 280 ${-40+i*6} 465 ${72+i*2} S710 ${230-i*10} 960 ${15+i*4}`}/>)}
  </svg>;
}

function Company({row}: {row:Contact}) {
  const initials = row.Company.split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase();
  const tone = Array.from(row.Company).reduce((n,c)=>n+c.charCodeAt(0),0)%6;
  return <div className="company-line">
    <span aria-hidden="true" data-tone={tone} className="monogram">{initials}</span>
    <div><h2>{row.Company}</h2>{row.Vertical && <p>{row.Vertical}</p>}</div>
  </div>;
}

function Email({address}: {address:string}) {
  const [feedback,setFeedback] = useState("");
  useEffect(()=>{
    if (!feedback) return;
    const timer = setTimeout(()=>setFeedback(""),1800);
    return ()=>clearTimeout(timer);
  },[feedback]);
  async function copy() {
    try { await navigator.clipboard.writeText(address); setFeedback("Copied"); }
    catch { setFeedback("Copy unavailable"); }
  }
  return <div className="email-line">
    <Mail size={16}/>
    <a title={address} href={"mailto:"+encodeURIComponent(address).replace("%40","@")}>{address}</a>
    <button className="icon-action" aria-label={"Copy "+address} title="Copy email" onClick={copy}>
      {feedback==="Copied"?<Check size={16}/>:<Copy size={15}/>}
      <span role="status">{feedback}</span>
    </button>
  </div>;
}

export function Outreach({rows}: {rows: Contact[]}) {
  const [search,setSearch] = useState("");
  const [selected,setSelected] = useState<Partial<Contact>>({});
  const [page,setPage] = useState(0);
  const [sort,setSort] = useState("");
  const [saved,setSaved] = useState<string[]>([]);
  const [savedOnly,setSavedOnly] = useState(false);
  const [sessionOnly,setSessionOnly] = useState(false);
  const [detail,setDetail] = useState<Contact>();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(()=>{
    try {
      const ids = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(ids)) setSaved(ids);
    } catch { setSessionOnly(true); }
    function shortcut(e:KeyboardEvent) {
      if (e.key==="/" && !e.metaKey && !e.ctrlKey && !dialog.current?.open && e.target===document.body) {
        e.preventDefault(); input.current?.focus();
      }
    }
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[]);

  const ids = new Set(saved);
  const bookmarked = rows.filter(row=>ids.has(identity(row)));
  const query = search.trim().toLowerCase();
  const matches = (savedOnly ? bookmarked : rows).filter(row =>
    filters.every(k=>!selected[k] || row[k].trim()===selected[k]) &&
    columns.some(k=>row[k].toLowerCase().includes(query))
  );
  if (sort) {
    const field = sort.slice(1) as Field;
    matches.sort((a,b)=>(sort[0]==="+"?1:-1)*a[field].localeCompare(b[field],undefined,{numeric:true}));
  }
  const current = Math.min(page,Math.max(0,Math.ceil(matches.length/pageSize)-1));
  const start = current*pageSize;
  const active = !!(search || Object.values(selected).some(Boolean));
  const position = detail ? matches.indexOf(detail) : -1;

  function clear() { setSelected({}); setSearch(""); setPage(0); }
  function changePage(index:number) {
    setPage(index);
    window.scrollTo({top:0});
  }
  function saveButton(row: Contact) {
    const id = identity(row);
    const pinned = ids.has(id);
    function toggle() {
      const next = pinned ? saved.filter(s=>s!==id) : [...saved,id];
      setSaved(next);
      try { localStorage.setItem(storageKey,JSON.stringify(next)); } catch { setSessionOnly(true); }
      if (savedOnly && pinned) dialog.current?.close();
    }
    return <button className="icon-action pin" aria-pressed={pinned} aria-label={"Bookmark "+row.Company}
      title={pinned?"Remove bookmark":"Save in this browser"} onClick={toggle}>
      <Bookmark size={19} fill={pinned?"currentColor":"none"}/>
    </button>;
  }

  return <main className="contact-hub">
    <div className="hub-inner">
      <header>
        <Wave/>
        <h1><span>GALSI</span> Contacts</h1>
        <button className="export" disabled={!matches.length} onClick={()=>download(matches)}><Download size={17}/>Export CSV</button>
      </header>
      <div className="filters">
        <label className="search"><Search size={20}/><input ref={input} type="search" aria-label="Search contacts" placeholder="Search companies, names or emails" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/>{!search && <kbd>/</kbd>}</label>
        {filters.map(field=><label key={field} className="pick">
          {field==="Vertical"?<Layers3 size={17}/>:<Building2 size={17}/>}
          <select aria-label={field} value={selected[field]??""} onChange={e=>{setSelected({...selected,[field]:e.target.value});setPage(0)}}>
            <option value="">{field==="Vertical"?"All verticals":"All sources"}</option>
            {Array.from(new Set(rows.map(r=>r[field].trim()).filter(Boolean))).sort().map(v=><option key={v}>{v}</option>)}
          </select><ChevronDown size={15}/>
        </label>)}
      </div>
      <div className="result-bar">
        <button aria-pressed={!savedOnly} onClick={()=>{setSavedOnly(false);setPage(0)}}>All contacts <span>{rows.length}</span></button>
        <button aria-pressed={savedOnly} onClick={()=>{setSavedOnly(true);setPage(0)}}><Bookmark size={15}/>Saved <span>{bookmarked.length}</span></button>
        <label className="pick sort"><ArrowUpDown size={16}/>
          <select value={sort} aria-label="Sort by" onChange={e=>{setSort(e.target.value);setPage(0)}}>
            <option value="">Sort by</option>
            {columns.flatMap(k=>["+", "-"].map(d=><option key={d+k} value={d+k}>{k} {d==="+"?"A–Z":"Z–A"}</option>))}
          </select><ChevronDown size={15}/>
        </label>
      </div>
      {sessionOnly && <p>Bookmarks are available for this session only.</p>}
      {active && <div className="applied"><span aria-live="polite">{matches.length} results</span><button onClick={clear}>Clear filters <X size={14}/></button></div>}
      <section aria-label="Contacts" className="contact-grid">
        {matches.slice(start,start+pageSize).map((row,i)=>{
          const emails = addresses(row);
          return <article key={identity(row)+i}>
            <button className="open-card" aria-label={"View "+row.Company} onClick={()=>{setDetail(row);dialog.current?.showModal()}}/>
            <Company row={row}/>{saveButton(row)}
            <div className="person"><UserRound size={16}/><span>{row[names]||"—"}</span></div>
            {emails[0] && <Email address={emails[0]}/>}
            <div className="card-foot">
              <Building2 size={15}/><span title={row[source]}>{row[source]}</span>
              {emails.length>1 && <small>+{emails.length-1} email{emails.length>2?"s":""}</small>}
              <ArrowUpRight size={18}/>
            </div>
          </article>;
        })}
      </section>
      {!matches.length && <div className="empty">
        {active?<><h2>No matching contacts</h2><button onClick={clear}>Clear filters</button></>:<><Bookmark/><h2>No saved contacts yet</h2><p>Use the bookmark on a card to save it in this browser.</p><button onClick={()=>setSavedOnly(false)}>Browse contacts</button></>}
      </div>}
      {!!matches.length && <footer>
        <span>{start+1}–{Math.min(start+pageSize,matches.length)} of {matches.length}</span>
        <button aria-label="Previous page" disabled={!current} onClick={()=>changePage(current-1)}><ChevronLeft/></button>
        {current+1}
        <button aria-label="Next page" disabled={start+pageSize>=matches.length} onClick={()=>changePage(current+1)}><ChevronRight/></button>
      </footer>}
      <dialog ref={dialog} aria-label="Contact details" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
        {detail && <div className="profile">
          <button className="close icon-action" aria-label="Close details" onClick={()=>dialog.current?.close()}><X size={20}/></button>
          <Company row={detail}/>
          <h3>Contact Name(s)</h3><p>{detail[names]||"—"}</p>
          <h3>Email(s)</h3>{addresses(detail).map((address,i)=><Email key={address+i} address={address}/>)}
          <h3>{source}</h3><p>{detail[source]}</p>
          <footer>{saveButton(detail)}
            <button aria-label="Previous contact" disabled={position<=0} onClick={()=>setDetail(matches[position-1])}><ChevronLeft/></button>
            {position+1} of {matches.length}
            <button aria-label="Next contact" disabled={position>=matches.length-1} onClick={()=>setDetail(matches[position+1])}><ChevronRight/></button>
          </footer>
        </div>}
      </dialog>
    </div>
  </main>;
}
