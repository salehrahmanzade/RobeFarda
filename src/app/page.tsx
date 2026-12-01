import { Sprout } from "lucide-react";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-12">
      <section
        className="rounded-[22px] p-8 text-white"
        style={{
          background:
            "linear-gradient(135deg, #1B4332 0%, #2D6A4F 60%, #40916C 100%)",
        }}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
            <Sprout className="h-6 w-6 text-[#D8F3DC]" aria-hidden="true" />
          </div>
          <div className="text-start">
            <p className="text-xs font-medium text-[#D8F3DC]">
              LifeOS · Phase 0 Foundation
            </p>
            <h1 className="text-2xl font-bold tracking-[-0.01em]">
              سیستم مدیریت زندگی هدف‌محور
            </h1>
          </div>
        </div>
        <p className="mt-4 text-sm text-white/90">
          زیرساخت پایه Next.js، TypeScript (Strict)، Drizzle ORM و سیستم طراحی
          Canopy &amp; Clarity آماده شده است.
        </p>
      </section>
    </main>
  );
}
