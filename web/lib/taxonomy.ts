export const VERTICALS = {
  "Digital Tech": ["other"],
  "Other (Environmental)": ["other"],
  "Therapeutics": ["small molecule", "biologics/antibodies", "cell & gene therapy", "RNA", "vaccines", "drug delivery", "other"],
  "Med-Tech / Devices": ["surgical & robotics", "cardiovascular", "neuro", "orthopedic", "wearables & monitoring", "imaging", "other"],
  "Diagnostics": ["molecular/genomic", "imaging-based", "point-of-care", "liquid biopsy", "other"],
  "Digital Health": ["clinical software/AI", "care delivery", "patient engagement", "health data infrastructure", "other"],
  "Research Tools & Platforms": ["lab automation", "bioinformatics/AI for discovery", "reagents & assays", "other"],
  "Other Life Sciences": ["ag-bio", "synthetic bio", "animal health", "other"],
} as const;
export type Vertical = keyof typeof VERTICALS;
export const STAGES = ["pre_seed", "seed", "seed_extension", "series_a", "series_b_plus", "grant_funded", "unknown"] as const;
export const OUTREACH_STATUSES = ["not_contacted", "contacted", "sent", "opened", "clicked", "bounced", "replied", "meeting", "beta_user", "declined", "do_not_contact"] as const;
