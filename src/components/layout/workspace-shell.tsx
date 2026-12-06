"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck2,
  CalendarDays,
  FolderKanban,
  Mountain,
  Menu,
  Moon,
  NotebookPen,
  PanelLeftOpen,
  Settings,
  Sprout,
  Sun,
  Timer,
  Target,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useTheme } from "@/components/ui/theme-provider";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/shared/utils/cn";
import { JalaliDatePill } from "./jalali-date-pill";

export interface InspectorPayload {
  readonly id?: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly badge?: React.ReactNode;
  readonly content: React.ReactNode;
  readonly footer?: React.ReactNode;
}

export interface WorkspaceInspectorContextValue {
  readonly inspector: InspectorPayload | null;
  readonly isOpen: boolean;
  readonly openInspector: (payload: InspectorPayload) => void;
  readonly updateInspector: (partial: Partial<InspectorPayload>) => void;
  readonly closeInspector: () => void;
  readonly reopenInspector: () => void;
}

const WorkspaceInspectorContext =
  React.createContext<WorkspaceInspectorContextValue | null>(null);

export function WorkspaceInspectorProvider({
  children,
}: {
  readonly children: React.ReactNode;
}) {
  const [inspector, setInspector] = React.useState<InspectorPayload | null>(
    null,
  );
  const [isOpen, setIsOpen] = React.useState(false);

  const openInspector = React.useCallback((payload: InspectorPayload) => {
    setInspector(payload);
    setIsOpen(true);
  }, []);

  const updateInspector = React.useCallback(
    (partial: Partial<InspectorPayload>) => {
      setInspector((prev) => (prev ? { ...prev, ...partial } : prev));
    },
    [],
  );

  const closeInspector = React.useCallback(() => {
    setIsOpen(false);
  }, []);

  const reopenInspector = React.useCallback(() => {
    setIsOpen((prev) => (inspector ? true : prev));
  }, [inspector]);

  const value = React.useMemo<WorkspaceInspectorContextValue>(
    () => ({
      inspector,
      isOpen,
      openInspector,
      updateInspector,
      closeInspector,
      reopenInspector,
    }),
    [
      inspector,
      isOpen,
      openInspector,
      updateInspector,
      closeInspector,
      reopenInspector,
    ],
  );

  return (
    <WorkspaceInspectorContext.Provider value={value}>
      {children}
    </WorkspaceInspectorContext.Provider>
  );
}

export function useInspector(): WorkspaceInspectorContextValue {
  const ctx = React.useContext(WorkspaceInspectorContext);
  if (!ctx) {
    throw new Error(
      "useInspector must be used within a WorkspaceInspectorProvider",
    );
  }
  return ctx;
}

interface WorkspaceHeaderMeta {
  readonly title?: string;
  readonly subtitle?: string;
}

interface WorkspaceHeaderContextValue {
  readonly headerMeta: WorkspaceHeaderMeta;
  readonly setHeaderMeta: (meta: WorkspaceHeaderMeta) => void;
  readonly actionsHost: HTMLDivElement | null;
}

const WorkspaceHeaderContext =
  React.createContext<WorkspaceHeaderContextValue | null>(null);

export interface WorkspacePageHeaderProps {
  readonly title?: string;
  readonly subtitle?: string;
  readonly actions?: React.ReactNode;
}

/**
 * Lets any workspace page customize the top canvas H1 title, optional subtitle,
 * and render stateful action buttons into the header actions slot.
 */
export function WorkspacePageHeader({
  title,
  subtitle,
  actions,
}: WorkspacePageHeaderProps) {
  const ctx = React.useContext(WorkspaceHeaderContext);
  const setHeaderMeta = ctx?.setHeaderMeta;

  React.useEffect(() => {
    if (!setHeaderMeta) return;
    setHeaderMeta({ title, subtitle });
    return () => {
      setHeaderMeta({});
    };
  }, [title, subtitle, setHeaderMeta]);

  if (!ctx || !actions || !ctx.actionsHost) {
    return null;
  }

  return createPortal(actions, ctx.actionsHost);
}

interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly Icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: readonly NavItem[] = [
  { href: "/today", label: "امروز", Icon: CalendarCheck2 },
  { href: "/planner", label: "برنامه‌ریز", Icon: CalendarDays },
  { href: "/focus", label: "تمرکز", Icon: Timer },
  { href: "/goals", label: "اهداف", Icon: Target },
  { href: "/knowledge", label: "سرزمین من", Icon: Mountain },
  { href: "/projects", label: "پروژه‌ها", Icon: FolderKanban },
  { href: "/notes", label: "یادداشت‌ها", Icon: NotebookPen },
  { href: "/settings", label: "تنظیمات", Icon: Settings },
  { href: "/profile", label: "پروفایل", Icon: UserRound },
];

const ROUTE_TITLES: Readonly<Record<string, string>> = {
  "/today": "برنامه امروز",
  "/planner": "برنامه‌ریز",
  "/focus": "تمرکز و زمان واقعی",
  "/goals": "اهداف و نقشه راه",
  "/knowledge": "سرزمین من و شبکهٔ دانش",
  "/projects": "پروژه‌ها",
  "/notes": "یادداشت‌ها و صندوق ورودی",
  "/settings": "تنظیمات",
  "/profile": "حساب کاربری",
};

function resolveRouteTitle(pathname: string): string {
  for (const [prefix, title] of Object.entries(ROUTE_TITLES)) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return title;
    }
  }
  return "LifeOS";
}

function isRouteActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function InspectorPanelContent({
  inspector,
  onClose,
}: {
  readonly inspector: InspectorPayload;
  readonly onClose: () => void;
}) {
  return (
    <>
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] p-4">
        <div className="min-w-0 flex-1 text-start">
          {inspector.badge ? <div className="mb-1.5">{inspector.badge}</div> : null}
          <h2 className="truncate text-[17px] font-semibold leading-snug text-[var(--text-primary)]">
            {inspector.title}
          </h2>
          {inspector.subtitle ? (
            <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
              {inspector.subtitle}
            </p>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="بستن پنل جزئیات"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {inspector.content}
      </div>

      {inspector.footer ? (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-4">
          {inspector.footer}
        </div>
      ) : null}
    </>
  );
}

function WorkspaceShellInner({
  children,
  timezone,
  calendarPreference,
}: {
  readonly children: React.ReactNode;
  readonly timezone: string;
  readonly calendarPreference: "jalali" | "gregorian";
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const { theme, toggleTheme } = useTheme();
  const { inspector, isOpen, closeInspector, reopenInspector } = useInspector();
  const [headerMeta, setHeaderMeta] = React.useState<WorkspaceHeaderMeta>({});
  const [actionsHost, setActionsHost] = React.useState<HTMLDivElement | null>(
    null,
  );

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        closeInspector();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeInspector]);

  const headerContextValue = React.useMemo<WorkspaceHeaderContextValue>(
    () => ({ headerMeta, setHeaderMeta, actionsHost }),
    [headerMeta, actionsHost],
  );

  const pageTitle = headerMeta.title ?? resolveRouteTitle(pathname);
  const showInspector = isOpen && inspector !== null;
  const themeLabel =
    theme === "dark" ? "تغییر به تم روشن" : "تغییر به تم تاریک";

  return (
    <TooltipProvider delayDuration={200}>
      <WorkspaceHeaderContext.Provider value={headerContextValue}>
        <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] md:flex">
          {/* Right Navigation Rail (Desktop 68px, Start side in RTL) */}
          <aside
            aria-label="ناوبری اصلی"
            className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[68px] md:shrink-0 md:flex-col md:items-center md:justify-between md:border-e md:border-[var(--border-subtle)] md:bg-[var(--bg-surface)] md:py-4"
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href="/today"
                  aria-label="صفحه امروز LifeOS"
                  className="forest-transition flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--tint-moss)] text-[#1B4332] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)] dark:text-[#52B788]"
                >
                  <Sprout className="h-5 w-5" aria-hidden="true" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="left">LifeOS · Canopy</TooltipContent>
            </Tooltip>

            <nav className="flex flex-col items-center gap-2">
              {NAV_ITEMS.map((item) => {
                const active = isRouteActive(pathname, item.href);
                const Icon = item.Icon;
                return (
                  <Tooltip key={item.href}>
                    <TooltipTrigger asChild>
                      <Link
                        href={item.href}
                        aria-label={item.label}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "forest-transition flex h-11 w-11 items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]",
                          active
                            ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
                        )}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="left">{item.label}</TooltipContent>
                  </Tooltip>
                );
              })}
            </nav>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={themeLabel}
                  className="forest-transition flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-sprout)]"
                >
                  {theme === "dark" ? (
                    <Sun className="h-5 w-5 text-[var(--accent-sun)]" aria-hidden="true" />
                  ) : (
                    <Moon className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">{themeLabel}</TooltipContent>
            </Tooltip>
          </aside>

          {/* Central Workspace Canvas */}
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-8">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 text-start">
                  <h1 className="truncate text-2xl font-bold tracking-[-0.01em] text-[var(--text-primary)]">
                    {pageTitle}
                  </h1>
                  {headerMeta.subtitle ? (
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                      {headerMeta.subtitle}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <JalaliDatePill timeZone={timezone} calendarPreference={calendarPreference} />
                  <div ref={setActionsHost} className="flex items-center gap-2" />
                  {inspector !== null && !isOpen ? (
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={reopenInspector}
                      aria-label="باز کردن پنل جزئیات"
                      title="باز کردن پنل جزئیات"
                    >
                      <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  ) : null}
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={themeLabel}
                    className="forest-transition flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] md:hidden"
                  >
                    {theme === "dark" ? (
                      <Sun
                        className="h-4 w-4 text-[var(--accent-sun)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Moon className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </header>

            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 md:pb-8 lg:px-8">
              {children}
            </main>
          </div>

          {/* Left Contextual Inspector Drawer (Desktop 360px, End side in RTL) */}
          <aside
            aria-label="پنل جزئیات"
            aria-hidden={!showInspector}
            className={cn(
              "hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:shrink-0 lg:flex-col lg:bg-[var(--bg-surface)] lg:transition-[width,opacity] lg:duration-200 lg:ease-[cubic-bezier(0.22,1,0.36,1)]",
              showInspector
                ? "lg:w-[360px] lg:border-s lg:border-[var(--border-subtle)] lg:opacity-100"
                : "lg:pointer-events-none lg:w-0 lg:overflow-hidden lg:border-s-0 lg:opacity-0",
            )}
          >
            {inspector ? (
              <InspectorPanelContent
                inspector={inspector}
                onClose={closeInspector}
              />
            ) : null}
          </aside>

          {/* Contextual Inspector Slide-Over Drawer for < lg */}
          {showInspector && inspector ? (
            <div
              className="fixed inset-0 z-50 lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label={inspector.title}
            >
              <div
                className="fixed inset-0 bg-[#0B1712]/45 backdrop-blur-[2px]"
                onClick={closeInspector}
                aria-hidden="true"
              />
              <div className="forest-fab-shadow forest-transition fixed inset-y-0 end-0 flex w-full max-w-[380px] flex-col border-s border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <InspectorPanelContent
                  inspector={inspector}
                  onClose={closeInspector}
                />
              </div>
            </div>
          ) : null}

          {/* Mobile Sticky Bottom Navigation Bar (< md) */}
          <nav
            aria-label="ناوبری موبایل"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-1.5 backdrop-blur-md md:hidden"
          >
            <div className="mx-auto grid max-w-md grid-cols-5 gap-1 pb-[env(safe-area-inset-bottom)]">
              {NAV_ITEMS.filter(item => ["/today","/goals","/knowledge","/notes"].includes(item.href)).map((item) => {
                const active = isRouteActive(pathname, item.href);
                const Icon = item.Icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "forest-transition flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-medium",
                      active
                        ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
              <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
                <DialogTrigger asChild><button className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px]"><Menu size={17}/>بیشتر</button></DialogTrigger>
                <DialogContent aria-describedby={undefined}><DialogTitle>بخش‌های دیگر</DialogTitle>
                  <nav className="mt-3 grid grid-cols-2 gap-2">{NAV_ITEMS.filter(item => !["/today","/goals","/knowledge","/notes"].includes(item.href)).map(item =>
                    <Link key={item.href} href={item.href} onClick={()=>setMoreOpen(false)} className="flex min-h-11 items-center gap-2 rounded-xl bg-[var(--bg-subtle)] px-3"><item.Icon className="size-4"/>{item.label}</Link>)}</nav>
                </DialogContent>
              </Dialog>
            </div>
          </nav>
        </div>
      </WorkspaceHeaderContext.Provider>
    </TooltipProvider>
  );
}

export function WorkspaceShell({
  children,
  timezone,
  calendarPreference,
}: {
  readonly children: React.ReactNode;
  readonly timezone: string;
  readonly calendarPreference: "jalali" | "gregorian";
}) {
  return (
    <WorkspaceInspectorProvider>
      <WorkspaceShellInner timezone={timezone} calendarPreference={calendarPreference}>{children}</WorkspaceShellInner>
    </WorkspaceInspectorProvider>
  );
}
