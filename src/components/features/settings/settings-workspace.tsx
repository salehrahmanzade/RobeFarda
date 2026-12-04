"use client";

import * as React from "react";
import { WorkspacePageHeader } from "@/components/layout";
import { LifeAreasSection } from "./life-areas-section";
import { SystemHealthCard } from "./system-health-card";
import { TagsSection } from "./tags-section";
import { ThemeCalendarCard } from "./theme-calendar-card";

export function SettingsWorkspace() {
  return (
    <div className="space-y-6">
      <WorkspacePageHeader
        title="تنظیمات"
        subtitle="شخصی‌سازی محیط کار، سلامت سیستم و مدیریت حوزه‌های زندگی و برچسب‌ها"
      />

      <div className="grid grid-cols-1 gap-6">
        <ThemeCalendarCard />
        <SystemHealthCard />
        <LifeAreasSection />
        <TagsSection />
      </div>
    </div>
  );
}
