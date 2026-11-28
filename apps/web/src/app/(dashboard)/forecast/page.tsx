"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import CashFlowChart, {
  type CashFlowDataPoint,
} from "@/components/charts/CashFlowChart";
import { formatINR, DEMO_MERCHANT_ID, API_BASE_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/common/Skeleton";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  PartyPopper,
  IndianRupee,
  Calendar,
  ShieldCheck,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Plus,
  Sparkles,
  PiggyBank,
  Star,
  Package,
  Users,
  BarChart3,
  Zap,
  CalendarDays,
  Receipt,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  Clock,
  Layers,
  Filter,
} from "lucide-react";

// ---------- Types for Cash Calendar API response ----------
interface CashCalendarInflow {
  id: string;
  invoice_number: string;
  customer_name: string;
  amount: number;
  is_promised: boolean;
  status: string;
}

interface CashCalendarOutflow {
  id: string;
  name: string;
  beneficiary: string;
  amount: number;
  category: string;
}

interface CashCalendarDay {
  date: string;
  day_name: string;
  formatted_date: string;
  is_today: boolean;
  inflow_total: number;
  outflow_total: number;
  net: number;
  cumulative: number;
  inflows: CashCalendarInflow[];
  outflows: CashCalendarOutflow[];
}

interface CashCalendarResponse {
  period_days: number;
  total_expected_in: number;
  total_expected_out: number;
  net_expected: number;
  days: CashCalendarDay[];
  disclaimer: string;
}

// ---------- Types for AI Forecast response ----------
interface ApiFestival {
  date: string;
  name: string;
  name_hi: string;
  impact_pct: number;
  category: string;
  expected_boost: number;
}

interface ApiRecommendation {
  type: string;
  text_hi: string;
  impact: number;
}

interface ApiForecastDay {
  date: string;
  predicted_income: number;
  predicted_expense: number;
  predicted_net: number;
  is_festival: boolean;
  festival_name?: string | null;
  festival_name_hi?: string | null;
  impact_pct: number;
}

interface ApiForecastResponse {
  merchant_id: string;
  period: string;
  predicted_income: number;
  predicted_expense: number;
  predicted_profit: number;
  confidence: number;
  daily_forecast: ApiForecastDay[];
  upcoming_festivals: ApiFestival[];
  cash_crunch_days: string[];
  recommendations: ApiRecommendation[];
  model_version: string;
}

// ---------- Fallback Demo Forecast Data (90 days) ----------

const INDIAN_FESTIVALS_FALLBACK: Array<{
  date: string;
  name: string;
  name_hi: string;
  impact_pct: number;
  category: string;
}> = [
  { date: "2026-04-06", name: "Ram Navami", name_hi: "राम नवमी", impact_pct: 60, category: "religious" },
  { date: "2026-04-14", name: "Baisakhi", name_hi: "बैसाखी", impact_pct: 40, category: "harvest" },
  { date: "2026-04-21", name: "Mahavir Jayanti", name_hi: "महावीर जयंती", impact_pct: 15, category: "religious" },
  { date: "2026-04-26", name: "Akshaya Tritiya", name_hi: "अक्षय तृतीया", impact_pct: 80, category: "shopping" },
  { date: "2026-05-12", name: "Buddha Purnima", name_hi: "बुद्ध पूर्णिमा", impact_pct: 15, category: "religious" },
  { date: "2026-05-25", name: "Eid ul-Fitr", name_hi: "ईद उल-फ़ित्र", impact_pct: 50, category: "religious" },
  { date: "2026-06-23", name: "Rath Yatra", name_hi: "रथ यात्रा", impact_pct: 30, category: "religious" },
];

function generateFallbackForecastData(): {
  daily: CashFlowDataPoint[];
  festivals: ApiFestival[];
  crunchDays: string[];
  recommendations: ApiRecommendation[];
} {
  const data: CashFlowDataPoint[] = [];
  const today = new Date();
  const avgIncome = 28000;
  const avgExpense = 18000;

  const festivalLookup: Record<string, (typeof INDIAN_FESTIVALS_FALLBACK)[0]> = {};
  for (const f of INDIAN_FESTIVALS_FALLBACK) {
    festivalLookup[f.date] = f;
  }

  const crunchDays: string[] = [];

  for (let i = 1; i <= 90; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().split("T")[0];
    const weekday = d.getDay();

    let dayIncome = avgIncome;
    let dayExpense = avgExpense;

    if (weekday === 0) {
      dayIncome *= 0.8;
      dayExpense *= 0.85;
    } else if (weekday === 6) {
      dayIncome *= 1.1;
    }

    const fest = festivalLookup[dateStr];
    const isFestival = !!fest;
    let festivalName: string | undefined;
    let impactPct = 0;

    if (fest) {
      festivalName = fest.name;
      impactPct = fest.impact_pct;
      dayIncome *= (1 + impactPct / 100);
      dayExpense *= (1 + impactPct / 300);
    }

    dayIncome += Math.sin(i * 0.15) * 3000;
    dayExpense += Math.cos(i * 0.1) * 2000;

    dayIncome = Math.round(dayIncome);
    dayExpense = Math.round(dayExpense);
    const net = dayIncome - dayExpense;
    const margin = Math.round(Math.abs(net) * 0.25);

    if (dayExpense > dayIncome) {
      crunchDays.push(dateStr);
    }

    data.push({
      date: dateStr,
      predicted_income: dayIncome,
      predicted_expense: dayExpense,
      predicted_net: net,
      confidence_upper: net + margin + 3000,
      confidence_lower: net - margin - 3000,
      is_festival: isFestival,
      festival_name: festivalName,
      is_crisis: dayExpense > dayIncome,
    });
  }

  const festivals: ApiFestival[] = INDIAN_FESTIVALS_FALLBACK
    .filter((f) => f.date >= today.toISOString().split("T")[0])
    .map((f) => ({
      date: f.date,
      name: f.name,
      name_hi: f.name_hi,
      impact_pct: f.impact_pct,
      category: f.category,
      expected_boost: Math.round(avgIncome * f.impact_pct / 100),
    }));

  const recommendations: ApiRecommendation[] = [
    {
      type: "festival_prep",
      text_hi: "Ram Navami (6 April) ke liye stock taiyaar karein. 60% zyada bikri expected.",
      impact: 16800,
    },
    {
      type: "festival_prep",
      text_hi: "Akshaya Tritiya (26 April) ke liye gold jewelry aur silk stock badhayein. 80% zyada bikri expected.",
      impact: 22400,
    },
    {
      type: "cash_crunch",
      text_hi: "Kuch dinon mein kharcha income se zyada hoga. Reserve rakhein.",
      impact: 0,
    },
    {
      type: "savings",
      text_hi: "Har mahine Rs 3,00,000 bacha sakte hain. FD ya mutual fund mein daalein.",
      impact: 300000,
    },
  ];

  return { daily: data, festivals, crunchDays, recommendations };
}

// ---------- What-If Scenarios ----------
interface Scenario {
  id: string;
  title: string;
  titleHindi: string;
  icon: typeof Users;
  currentLabel: string;
  currentValue: string;
  newLabel: string;
  newValue: string;
  changeLabel: string;
  impactLabel: string;
  impactValue: string;
  impactColor: string;
  verdict: string;
  verdictEn: string;
}

const PREBUILT_SCENARIOS: Scenario[] = [
  {
    id: "hire",
    title: "Hire 2 more staff",
    titleHindi: "2 aur staff rakhein",
    icon: Users,
    currentLabel: "Current expenses",
    currentValue: "Rs 2,14,000/month",
    newLabel: "New expenses",
    newValue: "Rs 2,38,000/month (+Rs 24,000)",
    changeLabel: "Impact on profit",
    impactLabel: "-7% margin drop",
    impactValue: "-7%",
    impactColor: "text-red-500",
    verdict: "Abhi hire mat karo. Diwali ke baad revenue stable ho toh consider karo",
    verdictEn: "Don't hire now. Consider after Diwali when revenue stabilizes.",
  },
  {
    id: "diwali-low",
    title: "Diwali sales 20% lower",
    titleHindi: "Diwali bikri 20% kam ho jaye",
    icon: BarChart3,
    currentLabel: "Expected Oct revenue",
    currentValue: "Rs 4,80,000",
    newLabel: "If -20%",
    newValue: "Rs 3,84,000",
    changeLabel: "Cash shortage",
    impactLabel: "Rs 96,000",
    impactValue: "-Rs 96K",
    impactColor: "text-red-500",
    verdict: "Rs 1L buffer rakhein Oct se pehle. FD todna pad sakta hai",
    verdictEn: "Keep Rs 1L buffer before Oct. May need to break FD.",
  },
  {
    id: "new-product",
    title: "Launch new product line",
    titleHindi: "Naya product line launch karein",
    icon: Package,
    currentLabel: "Current revenue",
    currentValue: "Rs 3,20,000/month",
    newLabel: "Projected revenue (3 months)",
    newValue: "Rs 3,84,000/month (+20%)",
    changeLabel: "Upfront investment",
    impactLabel: "Rs 80,000 one-time",
    impactValue: "+20%",
    impactColor: "text-emerald-500",
    verdict: "Achha idea hai! Akshaya Tritiya ke baad launch karo jab cash flow strong ho",
    verdictEn: "Good idea! Launch after Akshaya Tritiya when cash flow is strong.",
  },
];

function festivalGradient(category: string): string {
  switch (category) {
    case "shopping":
      return "from-yellow-400 to-amber-600";
    case "religious":
      return "from-orange-400 to-orange-600";
    case "harvest":
      return "from-green-400 to-emerald-600";
    case "national":
      return "from-blue-400 to-indigo-500";
    default:
      return "from-purple-400 to-purple-600";
  }
}

function daysUntil(dateStr: string): number {
  const target = new Date(dateStr);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function formatDateShort(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function ForecastPage() {
  // Navigation Tabs: Primary = Cash Calendar (Invoices & Bills), Secondary = Festival & Seasonality
  const [activeTab, setActiveTab] = useState<"calendar" | "festival">("calendar");

  // Cash Calendar state
  const [calendarHorizon, setCalendarHorizon] = useState<number>(30);
  const [calendarData, setCalendarData] = useState<CashCalendarResponse | null>(null);
  const [calendarLoading, setCalendarLoading] = useState<boolean>(true);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [filterActiveDaysOnly, setFilterActiveDaysOnly] = useState<boolean>(true);
  const [expandedDate, setExpandedDate] = useState<string | null>(null);

  // AI Forecast & Cash Calendar state
  const { lang, t } = useLanguage();
  const showHindi = lang === "hi";
  const [forecastData, setForecastData] = useState<CashFlowDataPoint[] | null>(null);
  const [upcomingFestivals, setUpcomingFestivals] = useState<ApiFestival[]>([]);
  const [cashCrunchDays, setCashCrunchDays] = useState<string[]>([]);
  const [recommendations, setRecommendations] = useState<ApiRecommendation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // What-If state
  const [expandedScenario, setExpandedScenario] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customHires, setCustomHires] = useState(0);
  const [customRevChange, setCustomRevChange] = useState(0);
  const [customExpense, setCustomExpense] = useState(0);
  const [customExpenseType, setCustomExpenseType] = useState<"one-time" | "recurring">("one-time");
  const [customResult, setCustomResult] = useState<{
    netImpact: number;
    marginChange: number;
    verdict: string;
    verdictEn: string;
  } | null>(null);

  // Auto-save state
  const [autoSaveOn, setAutoSaveOn] = useState(true);

  // Fetch Cash Calendar data from backend B2B router
  const fetchCalendar = async (days: number) => {
    setCalendarLoading(true);
    setCalendarError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${DEMO_MERCHANT_ID}/cash-calendar?days=${days}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: CashCalendarResponse = await res.json();
      setCalendarData(data);
    } catch (err: any) {
      console.error("Cash Calendar fetch failed:", err);
      setCalendarError(err.message || "Failed to load cash calendar");
    } finally {
      setCalendarLoading(false);
    }
  };

  // Fetch AI Festival forecast
  const fetchForecast = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/forecast/${DEMO_MERCHANT_ID}?period=90d`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: ApiForecastResponse = await res.json();

      const mapped: CashFlowDataPoint[] = (json.daily_forecast ?? []).map(
        (d: ApiForecastDay) => {
          const net = d.predicted_net ?? d.predicted_income - d.predicted_expense;
          const margin = Math.round(Math.abs(net) * 0.25);
          return {
            date: d.date,
            predicted_income: d.predicted_income,
            predicted_expense: d.predicted_expense,
            predicted_net: net,
            confidence_upper: net + margin + 3000,
            confidence_lower: net - margin - 3000,
            is_festival: d.is_festival,
            festival_name: d.festival_name ?? undefined,
            is_crisis: d.predicted_expense > d.predicted_income,
          };
        }
      );

      setForecastData(mapped);
      setUpcomingFestivals(json.upcoming_festivals ?? []);
      setCashCrunchDays(json.cash_crunch_days ?? []);
      setRecommendations(json.recommendations ?? []);
    } catch (err) {
      console.error("Forecast fetch failed, using fallback:", err);
      setError((err as Error).message);
      const fallback = generateFallbackForecastData();
      setForecastData(fallback.daily);
      setUpcomingFestivals(fallback.festivals);
      setCashCrunchDays(fallback.crunchDays);
      setRecommendations(fallback.recommendations);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendar(calendarHorizon);
    fetchForecast();
  }, []);

  const handleHorizonChange = (days: number) => {
    setCalendarHorizon(days);
    fetchCalendar(days);
  };

  // Active days for cash calendar
  const displayedCalendarDays = useMemo(() => {
    if (!calendarData?.days) return [];
    if (!filterActiveDaysOnly) return calendarData.days;
    return calendarData.days.filter((d) => d.inflows.length > 0 || d.outflows.length > 0);
  }, [calendarData, filterActiveDaysOnly]);

  // AI forecast stats
  const data = forecastData ?? [];
  const next30 = data.slice(0, 30);
  const totalIncome30 = next30.reduce((s, d) => s + d.predicted_income, 0);
  const totalExpense30 = next30.reduce((s, d) => s + d.predicted_expense, 0);
  const totalNet30 = totalIncome30 - totalExpense30;
  const crisisDays = data.filter((d) => d.is_crisis).length;
  const festivalDays = data.filter((d) => d.is_festival).length;

  const festivalRecs = useMemo(
    () => recommendations.filter((r) => r.type === "festival_prep"),
    [recommendations]
  );
  const crunchRecs = useMemo(
    () => recommendations.filter((r) => r.type === "cash_crunch"),
    [recommendations]
  );
  const savingsRecs = useMemo(
    () => recommendations.filter((r) => r.type === "savings"),
    [recommendations]
  );

  const calculateCustomImpact = () => {
    const monthlyIncome = totalIncome30;
    const monthlyExpense = totalExpense30;
    const hireCost = customHires * 10000 * (customExpenseType === "recurring" ? 1 : 0);
    const revenueChange = monthlyIncome * (customRevChange / 100);
    const expenseAdd = customExpenseType === "recurring" ? customExpense + hireCost : hireCost;
    const oneTimeExpense = customExpenseType === "one-time" ? customExpense : 0;

    const newIncome = monthlyIncome + revenueChange;
    const newExpense = monthlyExpense + expenseAdd + customHires * 10000;
    const netImpact =
      newIncome - newExpense - (monthlyIncome - monthlyExpense) - oneTimeExpense;
    const currentMargin =
      ((monthlyIncome - monthlyExpense) / monthlyIncome) * 100;
    const newMargin = ((newIncome - newExpense) / newIncome) * 100;
    const marginChange = newMargin - currentMargin;

    let verdict: string;
    let verdictEn: string;
    if (marginChange > 5) {
      verdict = "Bahut achha plan hai! Revenue growth kaafi strong hoga";
      verdictEn = "Great plan! Revenue growth will be quite strong";
    } else if (marginChange > 0) {
      verdict = "Theek hai, thoda fayda hoga. Dhyan se implement karo";
      verdictEn = "Okay, slight benefit. Implement carefully";
    } else if (marginChange > -5) {
      verdict = "Risk hai but manageable. 3 mahine ka buffer rakhein";
      verdictEn = "Risky but manageable. Keep 3 month buffer";
    } else {
      verdict = "Abhi mat karo. Pehle revenue badhao, phir sochein";
      verdictEn = "Don't do this now. Increase revenue first, then reconsider";
    }

    setCustomResult({ netImpact, marginChange, verdict, verdictEn });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <Link href="/dashboard" className="hover:text-slate-800 transition">Dashboard</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#002E6E] font-semibold">Cash Flow & Calendar</span>
        </div>

        {/* Header & Tab Selector */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Cash Flow & Upcoming Obligations</h1>
            <p className="text-sm text-slate-600 mt-1">
              Know exactly when invoice collections arrive and when business bills are due.
            </p>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex items-center p-1 bg-slate-200/80 rounded-xl">
            <button
              onClick={() => setActiveTab("calendar")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === "calendar"
                  ? "bg-white text-[#002E6E] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <CalendarDays className="w-4 h-4 text-[#002E6E]" />
              <span>Cash Calendar (Invoices & Bills)</span>
            </button>

            <button
              onClick={() => setActiveTab("festival")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === "festival"
                  ? "bg-white text-[#002E6E] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Festival Seasonality (AI)</span>
            </button>
          </div>
        </div>

        {/* TAB 1: CASH CALENDAR (INVOICES & BILLS) */}
        {activeTab === "calendar" && (
          <div className="space-y-6">
            {/* Fact-Based Honesty Banner */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-700 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-900 leading-relaxed">
                <span className="font-bold text-emerald-950">Fact-Based Operating Cash Projection:</span>{" "}
                This calendar is calculated directly from your recorded customer invoices, promised payment dates, and scheduled recurring bills (rent, salaries, utility vendors). It does not guess or assume hypothetical revenue.
              </div>
            </div>

            {/* Controls Row: Horizon Selector & Active Days Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-slate-400" /> Horizon:
                </span>
                {[7, 14, 30, 60].map((days) => (
                  <button
                    key={days}
                    onClick={() => handleHorizonChange(days)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                      calendarHorizon === days
                        ? "bg-[#002E6E] text-white shadow-xs"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                    }`}
                  >
                    Next {days} Days
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterActiveDaysOnly}
                    onChange={(e) => setFilterActiveDaysOnly(e.target.checked)}
                    className="rounded text-[#002E6E] focus:ring-0 w-4 h-4"
                  />
                  <span>Show only days with transactions</span>
                </label>

                <button
                  onClick={() => fetchCalendar(calendarHorizon)}
                  className="p-1.5 hover:bg-slate-100 text-slate-500 rounded-lg transition"
                  title="Refresh calendar"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Summary KPI Cards */}
            {calendarLoading ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-6 w-28" />
                  </div>
                ))}
              </div>
            ) : calendarData ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/20 shadow-sm">
                  <div className="text-xs text-emerald-800 font-medium flex items-center gap-1.5">
                    <ArrowDownRight className="w-4 h-4 text-emerald-600" />
                    Expected Collections
                  </div>
                  <div className="text-xl font-bold text-emerald-700 mt-1">
                    +{formatINR(calendarData.total_expected_in)}
                  </div>
                  <div className="text-[11px] text-emerald-600 mt-1">From open invoices & promises</div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-rose-200 bg-rose-50/20 shadow-sm">
                  <div className="text-xs text-rose-800 font-medium flex items-center gap-1.5">
                    <ArrowUpRight className="w-4 h-4 text-rose-600" />
                    Scheduled Bills & Payables
                  </div>
                  <div className="text-xl font-bold text-rose-700 mt-1">
                    -{formatINR(calendarData.total_expected_out)}
                  </div>
                  <div className="text-[11px] text-rose-600 mt-1">Rent, salaries & utility vendors</div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-blue-200 bg-blue-50/20 shadow-sm">
                  <div className="text-xs text-blue-800 font-medium flex items-center gap-1.5">
                    <IndianRupee className="w-4 h-4 text-blue-600" />
                    Net Cash Impact
                  </div>
                  <div className={`text-xl font-bold mt-1 ${calendarData.net_expected >= 0 ? "text-blue-700" : "text-rose-700"}`}>
                    {calendarData.net_expected >= 0 ? "+" : ""}{formatINR(calendarData.net_expected)}
                  </div>
                  <div className="text-[11px] text-blue-600 mt-1">Net surplus in {calendarHorizon} days</div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-xs text-slate-500 font-medium">Scheduled Days</div>
                  <div className="text-xl font-bold text-slate-900 mt-1">
                    {displayedCalendarDays.length}
                    <span className="text-xs font-normal text-slate-500 ml-1">of {calendarHorizon} days</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {calendarData.days.reduce((s, d) => s + d.inflows.length, 0)} invoices / {calendarData.days.reduce((s, d) => s + d.outflows.length, 0)} bills
                  </div>
                </div>
              </div>
            ) : null}

            {/* Daily Cash Activity Timeline / Ledger */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Day-by-Day Cash Ledger</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Itemized receivables and bills by due/promised date.
                  </p>
                </div>
                <Link
                  href="/invoices"
                  className="text-xs font-semibold text-[#002E6E] hover:underline flex items-center gap-1"
                >
                  Manage Invoices <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {calendarLoading ? (
                <div className="p-12 text-center text-xs text-slate-500">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#002E6E] mb-2" />
                  Calculating cash calendar from open invoices and bills...
                </div>
              ) : displayedCalendarDays.length === 0 ? (
                <div className="p-12 text-center space-y-2">
                  <CalendarDays className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">No scheduled cash events in this window</p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Try expanding your horizon to 30 or 60 days, or uncheck "Show only days with transactions".
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {displayedCalendarDays.map((day) => {
                    const isExpanded = expandedDate === day.date;
                    const hasActivity = day.inflows.length > 0 || day.outflows.length > 0;

                    return (
                      <div
                        key={day.date}
                        className={`p-4 transition ${day.is_today ? "bg-blue-50/30" : "hover:bg-slate-50/50"}`}
                      >
                        {/* Day Row Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <div className={`px-2.5 py-1 rounded-lg text-center font-bold text-xs border ${
                              day.is_today
                                ? "bg-[#002E6E] text-white border-[#002E6E]"
                                : "bg-slate-100 text-slate-700 border-slate-200"
                            }`}>
                              <div>{day.formatted_date}</div>
                              <div className="text-[10px] uppercase font-semibold opacity-80">{day.day_name}</div>
                            </div>

                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900 text-sm">{day.date}</span>
                                {day.is_today && (
                                  <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                                    TODAY
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                                <span>{day.inflows.length} expected collections</span>
                                <span>•</span>
                                <span>{day.outflows.length} scheduled bills</span>
                              </div>
                            </div>
                          </div>

                          {/* Daily Financial Totals */}
                          <div className="flex items-center gap-4 text-xs">
                            {day.inflow_total > 0 && (
                              <div className="text-right">
                                <div className="text-[10px] text-slate-400">Inflow</div>
                                <div className="font-bold text-emerald-700">+{formatINR(day.inflow_total)}</div>
                              </div>
                            )}

                            {day.outflow_total > 0 && (
                              <div className="text-right">
                                <div className="text-[10px] text-slate-400">Outflow</div>
                                <div className="font-bold text-rose-700">-{formatINR(day.outflow_total)}</div>
                              </div>
                            )}

                            <div className="text-right pl-3 border-l border-slate-200">
                              <div className="text-[10px] text-slate-400">Net Day Position</div>
                              <div className={`font-bold ${day.net >= 0 ? "text-slate-900" : "text-rose-600"}`}>
                                {day.net >= 0 ? "+" : ""}{formatINR(day.net)}
                              </div>
                            </div>

                            <button
                              onClick={() => setExpandedDate(isExpanded ? null : day.date)}
                              className="p-1 hover:bg-slate-200 text-slate-400 hover:text-slate-700 rounded-lg transition"
                              title="Toggle details"
                            >
                              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        {/* Expanded Itemized Details */}
                        {(isExpanded || hasActivity) && (
                          <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            {/* Inflow List */}
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide flex items-center gap-1">
                                <ArrowDownRight className="w-3.5 h-3.5" /> Expected Inflows
                              </div>
                              {day.inflows.length === 0 ? (
                                <div className="text-slate-400 italic text-[11px] pl-1">No collections due today</div>
                              ) : (
                                day.inflows.map((inv) => (
                                  <div
                                    key={inv.id}
                                    className="bg-emerald-50/50 border border-emerald-100 rounded-lg p-2.5 flex items-center justify-between"
                                  >
                                    <div>
                                      <div className="font-bold text-slate-900">{inv.customer_name}</div>
                                      <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5 mt-0.5">
                                        <span>{inv.invoice_number}</span>
                                        {inv.is_promised ? (
                                          <span className="px-1.5 py-0.2 rounded bg-purple-100 text-purple-700 font-sans text-[10px] font-semibold">
                                            Promised Date
                                          </span>
                                        ) : (
                                          <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-sans text-[10px] font-semibold">
                                            Invoice Due Date
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="text-right">
                                      <div className="font-bold text-emerald-700">{formatINR(inv.amount)}</div>
                                      <Link
                                        href="/invoices"
                                        className="text-[10px] text-[#002E6E] font-medium hover:underline"
                                      >
                                        Follow Up →
                                      </Link>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>

                            {/* Outflow List */}
                            <div className="space-y-1.5">
                              <div className="text-[11px] font-bold text-rose-800 uppercase tracking-wide flex items-center gap-1">
                                <ArrowUpRight className="w-3.5 h-3.5" /> Scheduled Bills
                              </div>
                              {day.outflows.length === 0 ? (
                                <div className="text-slate-400 italic text-[11px] pl-1">No bills due today</div>
                              ) : (
                                day.outflows.map((bill) => (
                                  <div
                                    key={bill.id}
                                    className="bg-rose-50/50 border border-rose-100 rounded-lg p-2.5 flex items-center justify-between"
                                  >
                                    <div>
                                      <div className="font-bold text-slate-900">{bill.name}</div>
                                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                                        <span>Payee: {bill.beneficiary}</span>
                                        <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 capitalize text-[10px]">
                                          {bill.category}
                                        </span>
                                      </div>
                                    </div>
                                    <div className="text-right font-bold text-rose-700">
                                      -{formatINR(bill.amount)}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: FESTIVAL & SEASONALITY FORECAST (AI) */}
        {activeTab === "festival" && (
          <div className="space-y-6">
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-center justify-between">
                <p className="text-xs text-red-700">API unavailable, showing demo data</p>
                <button
                  onClick={fetchForecast}
                  className="text-xs font-semibold text-red-700 flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Retry
                </button>
              </div>
            )}

            {/* AI Summary Cards */}
            <div className="grid grid-cols-3 gap-3">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="bg-white rounded-xl border border-gray-100 shadow-sm p-3"
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-[10px] text-gray-500">30D Income</span>
                </div>
                <p className="text-sm font-bold text-gray-900">{formatINR(totalIncome30)}</p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="bg-white rounded-xl border border-gray-100 shadow-sm p-3"
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <TrendingDown className="w-3.5 h-3.5 text-red-500" />
                  <span className="text-[10px] text-gray-500">30D Expense</span>
                </div>
                <p className="text-sm font-bold text-gray-900">{formatINR(totalExpense30)}</p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className={cn(
                  "rounded-xl border shadow-sm p-3",
                  totalNet30 >= 0 ? "bg-emerald-50 border-emerald-100" : "bg-red-50 border-red-100"
                )}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <IndianRupee className="w-3.5 h-3.5 text-[#002E6E]" />
                  <span className="text-[10px] text-gray-500">30D Net</span>
                </div>
                <p className={cn("text-sm font-bold", totalNet30 >= 0 ? "text-emerald-700" : "text-red-700")}>
                  {formatINR(totalNet30)}
                </p>
              </motion.div>
            </div>

            {/* Quick Stats Row */}
            <div className="flex items-center gap-4 px-1">
              <div className="flex items-center gap-1.5">
                <PartyPopper className="w-4 h-4 text-amber-500" />
                <span className="text-xs text-gray-600">
                  {festivalDays} festival days upcoming
                </span>
              </div>
              {crisisDays > 0 && (
                <div className="flex items-center gap-1.5 text-red-600">
                  <AlertTriangle className="w-4 h-4" />
                  <span className="text-xs font-medium">
                    {crisisDays} cash crunch days detected
                  </span>
                </div>
              )}
            </div>

            {/* Main Interactive Chart */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4"
            >
              <CashFlowChart data={data} />
            </motion.div>

            {/* What-If Scenarios */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  <h3 className="font-semibold text-gray-900">What-If Scenarios</h3>
                </div>
                <span className="text-xs text-purple-600 font-medium">AI Simulator</span>
              </div>

              <div className="space-y-3">
                {PREBUILT_SCENARIOS.map((scenario) => {
                  const Icon = scenario.icon;
                  const isExpanded = expandedScenario === scenario.id;
                  return (
                    <div
                      key={scenario.id}
                      className="border border-gray-100 rounded-xl p-3.5 hover:border-gray-200 transition-colors cursor-pointer"
                      onClick={() => setExpandedScenario(isExpanded ? null : scenario.id)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600 shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-900">{scenario.title}</p>
                            <p className="text-xs text-gray-500">{scenario.titleHindi}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={cn("text-xs font-bold", scenario.impactColor)}>
                            {scenario.impactValue}
                          </span>
                          {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-gray-100 space-y-2 text-xs">
                          <div className="flex justify-between text-gray-600">
                            <span>{scenario.currentLabel}:</span>
                            <span className="font-medium text-gray-800">{scenario.currentValue}</span>
                          </div>
                          <div className="flex justify-between text-gray-600">
                            <span>{scenario.newLabel}:</span>
                            <span className="font-medium text-gray-800">{scenario.newValue}</span>
                          </div>
                          <div className="bg-purple-50 rounded-lg p-2.5 text-purple-900 font-medium">
                            VyaparSaathi Verdict: {scenario.verdict}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>

            {/* Upcoming Festival Impact List */}
            {upcomingFestivals.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.55 }}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4"
              >
                <div className="flex items-center gap-2 mb-4">
                  <Star className="w-4 h-4 text-amber-500" />
                  <h3 className="font-semibold text-gray-900">Upcoming Festival Impact</h3>
                </div>

                <div className="space-y-3">
                  {upcomingFestivals.slice(0, 6).map((festival, i) => {
                    const daysLeft = daysUntil(festival.date);
                    return (
                      <div
                        key={`${festival.date}-${festival.name}`}
                        className="border border-gray-100 rounded-xl p-3.5"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={cn(
                                "w-9 h-9 rounded-lg bg-gradient-to-br flex items-center justify-center shrink-0",
                                festivalGradient(festival.category)
                              )}
                            >
                              <PartyPopper className="w-4 h-4 text-white" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-gray-900">{festival.name}</p>
                              <p className="text-[11px] text-gray-500">{festival.name_hi}</p>
                              <p className="text-[10px] text-gray-400">
                                {formatDateShort(festival.date)}
                                {daysLeft > 0 && ` (${daysLeft} din baaki)`}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md">
                            +{festival.impact_pct}% sales
                          </span>
                        </div>

                        <div className="flex items-start gap-2 bg-gray-50 rounded-lg p-2.5">
                          <Package className="w-3.5 h-3.5 text-gray-400 mt-0.5 shrink-0" />
                          <p className="text-[11px] text-gray-600 leading-relaxed">
                            Expected boost: {formatINR(festival.expected_boost)}. Stock pehle se ready rakhein.
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
