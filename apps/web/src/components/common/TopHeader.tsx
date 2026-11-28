"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Search, Mic, Sparkles } from "lucide-react";
import { LiveDot } from "./LiveDot";
import { LanguageToggle } from "./LanguageToggle";
import { useSocket } from "@/hooks/useSocket";
import { useLanguage } from "@/contexts/LanguageContext";
import { NotificationCenter } from "./NotificationCenter";

const PAGE_TITLES: Record<string, { title: { hi: string; en: string }; subtitle: { hi: string; en: string } }> = {
  "/": {
    title: { hi: "दुकान का हिसाब", en: "Dashboard" },
    subtitle: { hi: "किससे पैसे लेने हैं, समय पर तगादा और आने वाला कैश", en: "Know who owes you, follow up on time, and see expected cash" },
  },
  "/dashboard": {
    title: { hi: "दुकान का हिसाब", en: "Dashboard" },
    subtitle: { hi: "किससे पैसे लेने हैं, समय पर तगादा और आने वाला कैश", en: "Know who owes you, follow up on time, and see expected cash" },
  },
  "/udhari": {
    title: { hi: "उधार खाता व आवाज़ एंट्री", en: "Voice & Udhari Khata" },
    subtitle: { hi: "बोलकर या लिखकर उधार जोड़ें और ग्राहकों का हिसाब रखें", en: "Record credit by voice and track all customer balances" },
  },
  "/invoices": {
    title: { hi: "बिल व इनवॉइस", en: "Bills & Invoices" },
    subtitle: { hi: "पक्का बिल बनाएं और बकाया भुगतानों पर नज़र रखें", en: "Create tax bills and track receivables" },
  },
  "/invoices/matching": {
    title: { hi: "बैंक पासबुक मिलान", en: "Bank Reconciliation" },
    subtitle: { hi: "बैंक में आए पैसों का बहीखाते से मिलान करें", en: "Match bank credits with customer invoices" },
  },
  "/forecast": {
    title: { hi: "रोकड़ व बिल कैलेंडर", en: "Cash Calendar & Bills" },
    subtitle: { hi: "आने वाले पैसों व देय खर्चों का दैनिक कैलेंडर", en: "Daily projection of collections vs scheduled bills" },
  },
  "/whatsapp": {
    title: { hi: "वॉट्सऐप तगादा", en: "WhatsApp Reminders" },
    subtitle: { hi: "ग्राहकों को सौम्य तगादा संदेश भेजें", en: "Review and approve collection messages" },
  },
  "/gst": {
    title: { hi: "जीएसटी समरी", en: "GST Summary" },
    subtitle: { hi: "कर व टैक्स रिटर्न की जानकारी", en: "Tax calculations and GSTR summary" },
  },
  "/customers": {
    title: { hi: "ग्राहक सूची", en: "Customers List" },
    subtitle: { hi: "सभी खरीदारों का विवरण", en: "All registered buyers and customer accounts" },
  },
  "/vendors": {
    title: { hi: "विक्रेता खाता", en: "Vendor Ledger" },
    subtitle: { hi: "सप्लायर्स का हिसाब व ऑर्डर", en: "Supplier payables and orders" },
  },
};

export function TopHeader() {
  const pathname = usePathname();
  const { isConnected } = useSocket();
  const { lang, t } = useLanguage();
  const pageDef = PAGE_TITLES[pathname] || PAGE_TITLES["/"];
  const pageTitle = lang === "hi" ? pageDef.title.hi : pageDef.title.en;
  const pageSubtitle = lang === "hi" ? pageDef.subtitle.hi : pageDef.subtitle.en;

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-gray-200/60 bg-white/80 backdrop-blur-xl px-6 py-3 lg:px-8">
      {/* Left: Page Title */}
      <div className="flex items-center gap-3 min-w-0 pl-12 lg:pl-0">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-[#002E6E] tracking-tight">
              {pageTitle}
            </h1>
            {isConnected && (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-semibold">
                <LiveDot />
              </span>
            )}
          </div>
          <p className="text-xs text-gray-400 font-medium hidden sm:block">
            {pageSubtitle}
          </p>
        </div>
      </div>

      {/* Center: Search Bar */}
      <div className="hidden md:flex flex-1 max-w-md mx-4">
        <div className="relative w-full group">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-300 group-focus-within:text-[#00BAF2] transition-colors" />
          <input
            type="text"
            placeholder={lang === "hi" ? "ग्राहक, उधार या बिल खोजें..." : "Search transactions, customers, udhari..."}
            className="w-full h-9 pl-10 pr-4 rounded-xl border border-gray-200 bg-gray-50/50 text-sm text-gray-700 placeholder:text-gray-300 focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20 focus:border-[#00BAF2]/40 focus:bg-white transition-all"
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-gray-100 text-[10px] font-mono text-gray-400 border border-gray-200">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Language Toggle (Always accessible) */}
        <LanguageToggle />

        {/* AI Sparkle */}
        <button className="hidden sm:flex h-9 items-center gap-1.5 px-3 rounded-xl bg-gradient-to-r from-[#002E6E] to-[#00BAF2] text-white text-xs font-semibold shadow-lg shadow-[#00BAF2]/20 hover:shadow-[#00BAF2]/40 transition-all hover:scale-[1.02] active:scale-[0.98]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>{lang === "hi" ? "व्यापारसाथी" : "VyaparSaathi"}</span>
        </button>

        {/* Voice Input */}
        <button
          className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#00BAF2]/10 text-[#00BAF2] hover:bg-[#00BAF2]/20 transition-all hover:scale-105 active:scale-95"
          aria-label="Voice input"
        >
          <Mic className="h-4 w-4" />
          <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00BAF2] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00BAF2]" />
          </span>
        </button>

        {/* Notifications */}
        <NotificationCenter />

        {/* User Avatar */}
        <div className="hidden sm:flex h-9 w-9 rounded-xl bg-gradient-to-br from-[#002E6E] to-[#00BAF2] items-center justify-center text-white text-xs font-bold cursor-pointer hover:shadow-lg hover:shadow-[#00BAF2]/20 transition-all hover:scale-105">
          SS
        </div>
      </div>
    </header>
  );
}
