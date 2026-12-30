import { parse } from "csv-parse/sync";

const sharedInbox = /^(info|hello|contact|contactus|team|support|sales|partner|partners|cases|admin|office|inquiries|general|press|marketing|help)@[^\s@]+$/i;

export function readOutreach(csv: string) {
  const records: string[][] = parse(csv, { bom: true, skip_empty_lines: true });
  const [header, ...rows] = records;
  const columns = header?.filter(h => h !== "Location");
  for (const key of ["Company", "Vertical", "Accelerator / Source", "Contact Name(s)", "Email(s)"]) {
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

export const stepReasons = {
  "Review reply": "A reply was recorded. Check the conversation for any follow-up.",
  "Check email": "A bounce was recorded or an address looks incomplete. Verify the address before emailing.",
  "Find direct email": "Only shared inboxes are listed. Look for an individual address.",
  "Find name": "An email is listed without a named contact.",
  "No flags": "A name and an individual-looking address are listed. Delivery has not been verified.",
};

export function nextStep(row: Record<string, string>): keyof typeof stepReasons {
  const status = row["Email Status"]?.trim().toLowerCase();
  if (status === "replied") return "Review reply";
  const addresses = row["Email(s)"].split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
  if (status === "bounced" || !addresses.length ||
      addresses.some(s => !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)*\.[a-z]{2,}$/i.test(s))) {
    return "Check email";
  }
  if (addresses.every(address => sharedInbox.test(address))) return "Find direct email";
  const name = row["Contact Name(s)"].trim();
  if (!name || name.toLowerCase() === "general contact") return "Find name";
  return "No flags";
}
