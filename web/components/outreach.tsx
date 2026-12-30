"use client";
import "@fontsource-variable/open-sans/index.css";
import "./outreach.css";
import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { columns, contactsCsv, type Contact, type Field } from "@/lib/contact-columns";

const pageSize = 25;
const filters = ["Vertical", "Accelerator / Source"] as const;

function download(rows: Contact[]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([contactsCsv(rows)], {type:"text/csv;charset=utf-8"}));
  link.download = "GALSI Contacts.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function Outreach({rows}: {rows: Contact[]}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Partial<Contact>>({});
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{field: Field; direction: number}>();
  const query = search.trim().toLowerCase();
  const matches = rows.filter(row =>
    filters.every(k => !selected[k] || row[k].trim() === selected[k]) &&
    columns.some(k => row[k].toLowerCase().includes(query))
  );
  if (sort) matches.sort((a,b) => sort.direction * a[sort.field].localeCompare(b[sort.field], undefined, {numeric:true}));
  const start = page * pageSize;

  function changeSort(field: Field) {
    setSort(sort?.field !== field ? {field, direction:1} : sort.direction === 1 ? {field, direction:-1} : undefined);
    setPage(0);
  }

  return <main className="contact-sheet">
    <header>
      <h1>GALSI Contacts</h1>
      <button className="export" disabled={!matches.length} onClick={() => download(matches)}><Download size={17}/>Export CSV</button>
    </header>
    <section>
      <div className="controls">
        <label><Search size={18}/><input type="search" aria-label="Search contacts" placeholder="Search companies, names or emails" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/></label>
        {filters.map(field => <select key={field} aria-label={field} value={selected[field] ?? ""} onChange={e=>{setSelected({...selected,[field]:e.target.value});setPage(0)}}>
          <option value="">{field === "Vertical" ? "All verticals" : "All sources"}</option>
          {Array.from(new Set(rows.map(r=>r[field].trim()).filter(Boolean))).sort().map(v=><option key={v}>{v}</option>)}
        </select>)}
        <button disabled={!search && !Object.values(selected).some(Boolean)} onClick={()=>{setSearch("");setSelected({});setPage(0)}}>Clear filters</button>
      </div>
      <div className="sheet-scroll" key={JSON.stringify([page,search,selected,sort])}>
        <table aria-label="GALSI Contacts">
          <thead><tr>{columns.map(field=>{
            const active = sort?.field === field;
            const Icon = !active ? ArrowUpDown : sort.direction === 1 ? ArrowUp : ArrowDown;
            return <th scope="col" key={field} aria-sort={!active?"none":sort.direction===1?"ascending":"descending"}>
              <button onClick={()=>changeSort(field)}>{field}<Icon size={14}/></button>
            </th>;
          })}</tr></thead>
          <tbody>{matches.slice(start,start+pageSize).map((row,i)=><tr key={start+i}>
            {columns.map(field=><td key={field}>{field==="Email(s)" ?
              row[field].split(/[,;\n]/).map(s=>s.trim()).filter(Boolean).map((address,j)=>
                <a key={j} href={"mailto:"+encodeURIComponent(address).replace("%40","@")}>{address}</a>
              ) : row[field]}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      {!matches.length && <p>No contacts match these filters.</p>}
      <footer>
        <span aria-live="polite">{matches.length?start+1:0}–{Math.min(start+pageSize,matches.length)} of {matches.length}</span>
        <button aria-label="Previous page" disabled={!page} onClick={()=>setPage(page-1)}><ChevronLeft/></button>
        {page+1}
        <button aria-label="Next page" disabled={start+pageSize>=matches.length} onClick={()=>setPage(page+1)}><ChevronRight/></button>
      </footer>
    </section>
  </main>;
}
