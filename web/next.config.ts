import type { NextConfig } from "next";

const config: NextConfig = process.env.OUTREACH_CSV ? { devIndicators: false } : {};
export default config;
