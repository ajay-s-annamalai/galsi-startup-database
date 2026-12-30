import { columns, type Contact } from "./contact-columns";
import { parse } from "csv-parse/sync";

const sharedInbox = /^(info|hello|contact|contactus|team|support|sales|partner|partners|cases|admin|office|inquiries|general|press|marketing|help)@[^\s@]+$/i;

export function readOutreach(csv: string) {
  const records: string[][] = parse(csv, { bom: true, skip_empty_lines: true });
  const [header, ...rows] = records;
  const indexes = columns.map(key => {
    const index = header?.indexOf(key) ?? -1;
    if (index < 0) throw new Error("Missing outreach column " + key);
    return index;
  });
  return rows.map(values => {
    const row = Object.fromEntries(columns.map((key, i) => [key, values[indexes[i]]])) as Contact;
    if (!row["Accelerator / Source"].trim()) row["Accelerator / Source"] = "Scraped from CYC list";
    if (!row["Contact Name(s)"].trim() && sharedInbox.test(row["Email(s)"].trim())) {
      row["Contact Name(s)"] = "General Contact";
    }
    return row;
  });
}
