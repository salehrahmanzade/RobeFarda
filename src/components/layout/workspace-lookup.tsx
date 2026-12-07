"use client";

import Link from "next/link";
import { Bell, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { apiClient } from "@/shared/api/client";
import type { KnowledgeNode } from "@/shared/contracts/knowledge";
import { addDaysToIsoDate, formatJalaliDate, formatLocalIsoDate } from "@/shared/date-time";

const resultKinds = {
  goal: "هدف", roadmap: "مسیر", milestone: "ایستگاه", project: "پروژه",
  activity: "فعالیت", vision: "چشم‌انداز", note: "یادداشت", area: "حوزهٔ زندگی", tag: "برچسب",
};

const normalize = (value: string) =>
  value.normalize("NFKC").replaceAll("ي", "ی").replaceAll("ك", "ک").replace(/[\s‌]+/g, " ").trim().toLowerCase();

export function WorkspaceLookup({ timeZone }: { timeZone: string }) {
  const [mode, setMode] = useState<"search" | "alerts" | null>(null);
  const [query, setQuery] = useState("");
  const [nodes, setNodes] = useState<KnowledgeNode[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      apiClient.knowledge(undefined, { signal: request.signal }).then((world) => {
        if (!request.signal.aborted) {
          setNodes(world?.nodes ?? []);
          setFailed(false);
        }
      }).catch(() => {
        if (!request.signal.aborted) setFailed(true);
      });
    }, mode ? 0 : 900);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [mode, attempt]);

  const today = formatLocalIsoDate(new Date(), timeZone);
  const nextWeek = addDaysToIsoDate(today, 7);
  const term = normalize(query);
  const alerts = (nodes ?? []).filter((node) =>
      !node.archived && node.targetAt && ["active", "open"].includes(node.status ?? "") &&
      formatLocalIsoDate(node.targetAt, timeZone) <= nextWeek
    ).sort((a, b) => new Date(a.targetAt!).getTime() - new Date(b.targetAt!).getTime());
  const results = mode === "alerts"
    ? alerts
    : term ? (nodes ?? []).filter((node) => normalize(node.title).includes(term)).slice(0, 30) : [];

  function open(next: typeof mode) {
    setFailed(false);
    setQuery("");
    setMode(next);
  }

  return (
    <>
      <Dialog open={mode === "alerts"} onOpenChange={(value) => open(value ? "alerts" : null)}>
        <DialogTrigger asChild>
          <button type="button" className="workspace-icon workspace-bell" aria-label="یادآوری موعدها">
            <Bell size={23} />
            {alerts.length > 0 && <span className="workspace-count">{new Intl.NumberFormat("fa-IR").format(alerts.length)}</span>}
          </button>
        </DialogTrigger>
        {mode === "alerts" && <DialogContent aria-describedby={undefined}>
          <DialogTitle>یادآوری موعدها</DialogTitle>
          <p className="workspace-lookup-caption">موعدهای گذشته و هفت روز آینده</p>
          {renderResults()}
        </DialogContent>}
      </Dialog>
      <Dialog open={mode === "search"} onOpenChange={(value) => open(value ? "search" : null)}>
        <DialogTrigger asChild>
          <button type="button" className="workspace-search" aria-label="جست‌وجو در روبه‌فردا">
            <Search size={23} /><span>جست‌وجو در روبه‌فردا...</span>
          </button>
        </DialogTrigger>
        {mode === "search" && <DialogContent aria-describedby={undefined}>
          <DialogTitle>جست‌وجو در روبه‌فردا</DialogTitle>
          <input className="workspace-lookup-input" type="search" placeholder="نام هدف، پروژه یا یادداشت" aria-label="عبارت جست‌وجو"
            value={query} onChange={(event) => setQuery(event.target.value)} />
          {term && renderResults()}
        </DialogContent>}
      </Dialog>
    </>
  );

  function renderResults() {
    if (failed) return <button className="workspace-lookup-caption underline" onClick={() => {
      setFailed(false);
      retry((value) => value + 1);
    }}>دریافت اطلاعات ناموفق بود. تلاش دوباره</button>;
    if (!nodes) return <p className="workspace-lookup-caption" role="status">در حال دریافت…</p>;
    if (!results.length) return <p className="workspace-lookup-caption" role="status">
      {mode === "alerts" ? "موعدی در این بازه ثبت نشده است." : "نتیجه‌ای پیدا نشد."}
    </p>;
    return <ul className="workspace-lookup-results">{results.map((node) =>
      <li key={node.key}>
        <Link href={`/knowledge?${node.kind === "goal" ? "goalId=" + node.key.slice(5) : "node=" + encodeURIComponent(node.key)}`} onClick={() => open(null)}>
          <strong>{node.title}</strong>
          <span>{resultKinds[node.kind]}{mode === "alerts" && node.targetAt && ` · ${formatJalaliDate(node.targetAt, timeZone)}`}</span>
        </Link>
      </li>
    )}</ul>;
  }
}
