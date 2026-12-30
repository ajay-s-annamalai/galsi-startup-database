import { expect, test } from "vitest";
import { readOutreach, nextStep } from "./outreach";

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

test.each([
  ["Replied", "info@example.org", "", "Review reply"],
  ["Bounced", "info@example.org", "", "Check email"],
  ["", "hello@example.c", "", "Check email"],
  ["", "", "Ana", "Check email"],
  ["Sent", "hello@example.org, INFO@example.org", "Ana", "Find direct email"],
  ["", "ana@example.org", "", "Find name"],
  ["Not tracked", "info@example.org, ana@example.org", "Ana", "No flags"],
])("suggests a step for %s / %s", (status, email, name, expected) => {
  expect(nextStep({"Email Status":status, "Email(s)":email, "Contact Name(s)":name})).toBe(expected);
});
