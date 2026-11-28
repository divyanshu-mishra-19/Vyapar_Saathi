"use client";

import { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Receipt,
  CheckCircle2,
  TrendingUp,
  MessageCircle,
  Mic,
} from "lucide-react";

export type TabId = "dashboard" | "invoices" | "udhari" | "matching" | "calendar";

interface BottomNavProps {
  activeTab?: TabId;
  onTabChange?: (tab: TabId) => void;
  className?: string;
}

interface NavItem {
  id: TabId;
  label: string;
  hindiLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  href: string;
}

const navItems: NavItem[] = [
  { id: "dashboard", label: "Home", hindiLabel: "होम", icon: LayoutDashboard, href: "/dashboard" },
  { id: "invoices", label: "Bills", hindiLabel: "बिल", icon: Receipt, href: "/invoices" },
  { id: "udhari", label: "Voice Udhaar", hindiLabel: "बोलकर उधार", icon: Mic, href: "/udhari" },
  { id: "matching", label: "Bank", hindiLabel: "पासबुक", icon: CheckCircle2, href: "/invoices/matching" },
  { id: "calendar", label: "Cash Flow", hindiLabel: "रोकड़", icon: TrendingUp, href: "/forecast" },
];

/**
 * Mobile bottom tab navigation with 5 tabs.
 * The Voice tab has a larger circular mic button.
 * Navigates to actual pages using Next.js router.
 */
export function BottomNav({
  activeTab: controlledTab,
  onTabChange,
  className,
}: BottomNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [internalTab, setInternalTab] = useState<TabId>("dashboard");

  // Determine active tab from URL
  const tabFromPath = navItems.find(item => item.href === pathname)?.id || "dashboard";
  const activeTab = controlledTab ?? tabFromPath;

  function handleTabPress(tab: TabId) {
    setInternalTab(tab);
    onTabChange?.(tab);
    const item = navItems.find(i => i.id === tab);
    if (item) router.push(item.href);
  }

  return (
    <nav
      className={cn(
        "fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white pb-safe",
        className
      )}
      role="tablist"
      aria-label="Main navigation"
    >
      <div className="mx-auto flex h-16 max-w-lg items-end justify-around px-2">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const isCenter = item.id === "udhari";
          const Icon = item.icon;

          if (isCenter) {
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={isActive}
                aria-label={`${item.label} - ${item.hindiLabel}`}
                onClick={() => handleTabPress(item.id)}
                className="relative -mt-5 flex flex-col items-center"
              >
                <div
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-full shadow-lg transition-all duration-200",
                    isActive
                      ? "bg-[#002E6E] scale-110 shadow-blue-900/40"
                      : "bg-[#00BAF2] hover:bg-[#00a3d4]"
                  )}
                >
                  <Icon className="h-5 w-5 text-white" />
                </div>
                <span
                  className={cn(
                    "mt-1 text-[10px] font-medium",
                    isActive
                      ? "text-[#002E6E] font-bold"
                      : "text-slate-500"
                  )}
                >
                  {item.label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              role="tab"
              aria-selected={isActive}
              aria-label={`${item.label} - ${item.hindiLabel}`}
              onClick={() => handleTabPress(item.id)}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 py-2 transition-colors duration-200",
                isActive
                  ? "text-munim-primary"
                  : "text-munim-text-secondary hover:text-munim-text-primary"
              )}
            >
              <Icon
                className={cn(
                  "h-5 w-5 transition-colors",
                  isActive ? "text-munim-primary" : "text-munim-text-secondary"
                )}
              />
              <span className="text-[10px] font-medium">{item.hindiLabel}</span>
              {isActive && (
                <span className="absolute -top-px left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full bg-munim-primary" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
