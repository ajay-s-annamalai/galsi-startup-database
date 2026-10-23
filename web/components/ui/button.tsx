import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
const variants = cva("inline-flex items-center justify-center rounded-lg text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-50 disabled:pointer-events-none", { variants: { variant: { default: "bg-teal-800 text-white hover:bg-teal-700", outline: "border border-slate-300 bg-transparent hover:bg-slate-100" }, size: { default: "h-10 px-4", sm: "h-8 px-3" } }, defaultVariants: { variant: "default", size: "default" } });
export function Button({ className, variant, size, ...props }: React.ComponentProps<"button"> & VariantProps<typeof variants>) { return <button className={cn(variants({ variant, size, className }))} {...props} />; }
