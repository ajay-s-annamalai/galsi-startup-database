import { parse } from "csv-parse/sync";

const sharedInbox = /^(info|hello|contact|contactus|team|support|sales|partner|partners|cases|admin|office|inquiries|general|press|marketing|help)@[^\s@]+$/i;

export function readOutreach(csv: string) {
  const records: string[][] = parse(csv, { bom: true, skip_empty_lines: true });
  const [header, ...rows] = records;
  const columns = header?.filter(h => h !== "Location");
  for (const key of ["Company", "Vertical", "Accelerator / Source", "Contact Name(s)", "Email(s)", "Email Status"]) {
    if (!columns?.includes(key)) throw new Error("Missing outreach column " + key);
  }
  return rows.map(values => {
    const row: Record<string, string> = Object.fromEntries(header.map((h, i) => [h, values[i]]));
    delete row.Location;
    if (!row["Accelerator / Source"].trim()) row["Accelerator / Source"] = "Scraped from CYC list";
    if (!row["Contact Name(s)"].trim() && sharedInbox.test(row["Email(s)"].trim())) {
      row["Contact Name(s)"] = "General Contact";
    }
    return row;
  });
}
