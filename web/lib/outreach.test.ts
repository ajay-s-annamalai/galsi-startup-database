import { contactsCsv } from "./contact-columns";
import { expect, test } from "vitest";
import { readOutreach } from "./outreach";

test("preserves duplicate companies, quoted fields and named contacts", () => {
  const rows = readOutreach(`Company,Vertical,Location,Accelerator / Source,Contact Name(s),Email(s),Email Status,Notes
Acme,Tech,MI,,, ContactUs@example.com,,"one, two"
Acme,Tech,MI,Program,Ana,info@example.com,Sent,
Acme,Tech,MI,,,ana@example.com,,`);
  expect(rows).toHaveLength(3);
  expect(Object.keys(rows[0])).toEqual(["Company","Vertical","Accelerator / Source","Contact Name(s)","Email(s)"]);
  expect(rows[0]).toMatchObject({"Contact Name(s)": "General Contact", "Accelerator / Source": "Scraped from CYC list"});
  expect(rows[1]).toMatchObject({"Contact Name(s)": "Ana", "Accelerator / Source": "Program"});
  expect(rows[2]["Contact Name(s)"]).toBe("");
});

test("exports only directory fields and preserves multiple contacts", () => {
  const rows = readOutreach(`Type,Company,Vertical,Accelerator / Source,Contact Name(s),Email(s),Notes
Startup,Acme,Tech,Program,"Ana, Bob","ana@example.org, bob@example.org",hidden`);
  const csv = contactsCsv(rows);
  expect(csv).not.toMatch(/Startup|hidden|Notes|Type/);
  expect(readOutreach(csv)).toEqual(rows);
});
