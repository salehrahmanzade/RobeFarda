"use client";
import { useMemo, useState } from "react";
import { ChevronDown, Network, Search } from "lucide-react";
import type {
  KnowledgeKey,
  KnowledgeKind,
  KnowledgeNode,
  KnowledgeWorld,
} from "@/shared/contracts/knowledge";
import { areaBranch, fa, names, states, type WorldIndex } from "./world-model";

export function DomainGraph({
  world,
  index,
  initial,
  inspect,
}: {
  world: KnowledgeWorld;
  index: WorldIndex;
  initial?: KnowledgeKey;
  inspect: (node: KnowledgeNode) => void;
}) {
  const [focus, setFocus] = useState(initial);
  const [term, setTerm] = useState("");
  const [area, setArea] = useState<KnowledgeKey | "">("");
  const [status, setStatus] = useState("");
  const [zoom, setZoom] = useState(1);
  const [expanded, setExpanded] = useState<
    Partial<Record<KnowledgeKind, boolean>>
  >({});
  const branch = useMemo(
    () => (area ? areaBranch(index, area) : null),
    [area, index],
  );
  const eligible = world.nodes.filter(
    (n) =>
      (!branch || branch.has(n.key)) &&
      (!status ||
        (status === "archived"
          ? n.archived
          : n.status === status && !n.archived)),
  );
  const candidates = eligible.filter((n) => n.title.includes(term.trim()));
  const center = candidates.find((n) => n.key === focus) ?? candidates[0];
  const allowed = new Set(eligible.map((n) => n.key));
  const neighbors = center
    ? index.neighbors(center.key).filter((n) => allowed.has(n.key))
    : [];
  function follow(n: KnowledgeNode) {
    setTerm("");
    setFocus(n.key);
    setExpanded({});
  }
  return (
    <section className="hub-panel hub-graph">
      <div className="hub-controls">
        <label>
          <Search size={16} />
          <input
            aria-label="جست‌وجوی گره"
            placeholder="جست‌وجوی گره…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </label>
        <select
          aria-label="فیلتر حوزهٔ زندگی"
          value={area}
          onChange={(e) => setArea(e.target.value as KnowledgeKey | "")}
        >
          <option value="">همهٔ حوزه‌ها</option>
          {world.nodes
            .filter((n) => n.kind === "area")
            .map((n) => (
              <option key={n.key} value={n.key}>
                {n.title}
              </option>
            ))}
        </select>
        <select
          aria-label="فیلتر وضعیت"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">همهٔ وضعیت‌ها</option>
          {Object.entries({ ...states, archived: "آرشیوشده" }).map(
            ([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ),
          )}
        </select>
      </div>
      <label className="hub-field">
        مرکز گراف
        <select
          value={center?.key ?? ""}
          onChange={(e) => setFocus(e.target.value as KnowledgeKey)}
        >
          {candidates.map((n) => (
            <option key={n.key} value={n.key}>
              {names[n.kind]} · {n.title}
            </option>
          ))}
        </select>
      </label>
      {center ? (
        <>
          <div
            className="hub-graph-scroll"
            tabIndex={0}
            aria-label="پیمایش شبکهٔ روابط"
          >
            <div
              className="hub-network"
              style={{ minWidth: zoom * 100 + "%", fontSize: zoom + "em" }}
            >
              <button className="hub-center" onClick={() => inspect(center)}>
                <Network />
                <small>{names[center.kind]}</small>
                <strong>{center.title}</strong>
              </button>
              <div className="hub-branches">
                {Object.keys(names).map((k) => {
                  const kind = k as KnowledgeKind,
                    group = neighbors.filter((n) => n.kind === kind);
                  if (!group.length) return null;
                  const open = expanded[kind] ?? true;
                  return (
                    <section key={kind} className="hub-branch">
                      <button
                        aria-expanded={open}
                        onClick={() =>
                          setExpanded({ ...expanded, [kind]: !open })
                        }
                      >
                        <ChevronDown size={16} />
                        {names[kind]} · {fa.format(group.length)}
                      </button>
                      {open && (
                        <div className="hub-leaves">
                          {group.map((n) => (
                            <button key={n.key} onClick={() => follow(n)}>
                              {n.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
                {!neighbors.length && (
                  <p>رابطه‌ای با این فیلترها دیده نمی‌شود.</p>
                )}
              </div>
            </div>
          </div>
          <div className="hub-graph-tools">
            <button disabled={zoom >= 2} onClick={() => setZoom(zoom + 0.25)}>
              بزرگ‌نمایی
            </button>
            <button onClick={() => setZoom(1)}>اندازهٔ اصلی</button>
            <button disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.25)}>
              کوچک‌نمایی
            </button>
          </div>
        </>
      ) : (
        <p>گره‌ای با این مشخصات پیدا نشد.</p>
      )}
    </section>
  );
}
