"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { reset: () => void }) { return <main className="p-12"><h1 className="text-2xl font-semibold">The workspace could not load.</h1><p className="my-4">Please try again. If this continues, check the server configuration.</p><Button onClick={reset}>Try again</Button></main>; }
