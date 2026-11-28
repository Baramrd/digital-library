"use client";

import { useCallback, useEffect, useState } from "react";

type HealthState =
  | { kind: "loading"; text: string }
  | { kind: "connected"; text: string }
  | { kind: "error"; text: string };

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function fetchHealth(): Promise<HealthState> {
  try {
    const res = await fetch(`${API_URL}/api/health`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: { message?: string } = await res.json();
    return { kind: "connected", text: `Connected: ${data.message ?? "FastAPI backend is running"}` };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Connection failed";
    return { kind: "error", text: `Backend offline (${detail})` };
  }
}

export default function Home() {
  const [health, setHealth] = useState<HealthState>({
    kind: "loading",
    text: "Checking FastAPI backend...",
  });

  const retry = useCallback(async () => {
    setHealth({ kind: "loading", text: "Checking FastAPI backend..." });
    setHealth(await fetchHealth());
  }, []);

  useEffect(() => {
    let active = true;
    fetchHealth().then((nextState) => {
      if (active) setHealth(nextState);
    });
    return () => {
      active = false;
    };
  }, []);

  const badgeStyle =
    health.kind === "connected"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : health.kind === "error"
        ? "border-rose-200 bg-rose-50 text-rose-800"
        : "border-zinc-200 bg-zinc-50 text-zinc-700";

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 p-6 font-sans text-zinc-900">
      <section className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Digital Library IR System</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Next.js frontend is running on localhost. API target:{" "}
          <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs">{API_URL}</code>
        </p>
        <div className={`mt-6 rounded-lg border px-4 py-3 text-sm font-medium ${badgeStyle}`}>
          {health.text}
        </div>
        <button
          type="button"
          onClick={retry}
          className="mt-4 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Retry Connection
        </button>
      </section>
    </main>
  );
}
