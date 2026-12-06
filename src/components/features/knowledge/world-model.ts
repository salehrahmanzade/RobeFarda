import type {
  KnowledgeKey,
  KnowledgeKind,
  KnowledgeNode,
  KnowledgeWorld,
} from "@/shared/contracts/knowledge";

export const names: Record<KnowledgeKind, string> = {
  area: "حوزهٔ زندگی",
  vision: "چشم‌انداز",
  goal: "هدف",
  roadmap: "مسیر",
  milestone: "ایستگاه",
  project: "پروژه",
  activity: "فعالیت",
  note: "یادداشت",
  tag: "برچسب",
};
export const states: Record<string, string> = {
  active: "فعال",
  open: "باز",
  on_hold: "در انتظار",
  cancelled: "لغوشده",
  completed: "تکمیل‌شده",
};
export const modes: Record<string, string> = {
  manual: "دستی",
  automatic: "فعالیت‌های یکتا",
  weighted_automatic: "وزن‌دار",
  hybrid: "ترکیبی",
};
export const fa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });
export const percent = (node: KnowledgeNode) =>
  node.progress === null ? "—" : fa.format(node.progress) + "٪";

export function growth(progress: number | null) {
  if (progress === null) return { level: 0, label: "در انتظار محاسبه" };
  if (progress === 0) return { level: 0, label: "آغاز مسیر" };
  if (progress < 40) return { level: 1, label: "جوانه‌زنی" };
  if (progress < 85) return { level: 2, label: "در حال رویش" };
  return { level: 3, label: "شکوفایی" };
}

export function indexWorld(world: KnowledgeWorld) {
  const byKey = new Map(world.nodes.map((n) => [n.key, n]));
  const rank = new Map(world.nodes.map((n, i) => [n.key, i]));
  const outgoing = new Map<KnowledgeKey, KnowledgeNode[]>();
  const incoming = new Map<KnowledgeKey, KnowledgeNode[]>();
  function append(
    map: typeof outgoing,
    key: KnowledgeKey,
    node: KnowledgeNode,
  ) {
    const list = map.get(key);
    if (list) list.push(node);
    else map.set(key, [node]);
  }
  for (const { from, to } of world.edges) {
    const parent = byKey.get(from),
      child = byKey.get(to);
    if (parent && child) {
      append(outgoing, from, child);
      append(incoming, to, parent);
    }
  }
  for (const groups of [outgoing, incoming]) {
    for (const list of groups.values())
      list.sort((a, b) => rank.get(a.key)! - rank.get(b.key)!);
  }
  function children(key: KnowledgeKey, kind?: KnowledgeKind) {
    const all = outgoing.get(key) ?? [];
    return kind ? all.filter((n) => n.kind === kind) : all;
  }
  function neighbors(key: KnowledgeKey) {
    return [...(incoming.get(key) ?? []), ...children(key)];
  }
  return { byKey, children, neighbors };
}
export type WorldIndex = ReturnType<typeof indexWorld>;

export function areaBranch(index: WorldIndex, root: KnowledgeKey) {
  const seen = new Set<KnowledgeKey>([root]);
  const stack = [root];
  while (stack.length) {
    for (const child of index.children(stack.pop()!)) {
      if (!seen.has(child.key)) {
        seen.add(child.key);
        stack.push(child.key);
      }
    }
  }
  return seen;
}
export function routeStops(index: WorldIndex, route: KnowledgeNode) {
  return index
    .children(route.key, "milestone")
    .flatMap((station) => [station, ...index.children(station.key, "project")]);
}
