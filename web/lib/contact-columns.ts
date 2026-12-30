export const columns = ["Company", "Vertical", "Accelerator / Source", "Contact Name(s)", "Email(s)"] as const;
export type Field = typeof columns[number];
export type Contact = Record<Field, string>;

export function contactsCsv(rows: Contact[]) {
  return [columns, ...rows.map(row => columns.map(field => row[field]))]
    .map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(","))
    .join("\r\n") + "\r\n";
}
