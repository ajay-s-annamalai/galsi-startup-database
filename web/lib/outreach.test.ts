import { expect, test } from "vitest";
import { readOutreach } from "./outreach";

test("preserves duplicate companies, quoted fields and named contacts", () => {
  const rows = readOutreach(`Company,Vertical,Location,Accelerator / Source,Contact Name(s),Email(s),Email Status,Notes
Acme,Tech,MI,,, ContactUs@example.com,,"one, two"
Acme,Tech,MI,Program,Ana,info@example.com,Sent,
Acme,Tech,MI,,,ana@example.com,,`);
  expect(rows).toHaveLength(3);
  expect(rows[0]).not.toHaveProperty("Location");
  expect(rows[0]).toMatchObject({"Contact Name(s)": "General Contact", "Accelerator / Source": "Scraped from CYC list", Notes: "one, two"});
  expect(rows[1]).toMatchObject({"Contact Name(s)": "Ana", "Accelerator / Source": "Program"});
  expect(rows[2]["Contact Name(s)"]).toBe("");
});
