"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { formatINR, DEMO_MERCHANT_ID, API_BASE_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useToast } from "@/contexts/ToastContext";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  Receipt,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Send,
  FileSpreadsheet,
  Building2,
  CreditCard,
  X,
  ChevronRight,
  TrendingUp,
  AlertTriangle,
  IndianRupee,
  RefreshCw,
  Phone,
  MessageCircle,
  HelpCircle,
  Mic,
} from "lucide-react";

// Format currency as ₹1,25,000
function formatRupee(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  const formatted = abs.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  return `${sign}₹${formatted}`;
}

interface FollowUpInvoice {
  id: string;
  invoice_number: string;
  customer_name: string;
  customer_phone?: string;
  customer_email?: string;
  total: number;
  amount_paid: number;
  remaining: number;
  due_date: string;
  days_overdue: number;
  status: "open" | "partial" | "overdue" | "disputed" | "paid";
  dispute_reason?: string;
  promised_payment?: {
    promised_date?: string;
    promised_amount?: number;
  };
}

interface RecentPayment {
  id: string;
  invoice_id: string;
  amount: number;
  payment_date: string;
  payment_mode: string;
  reference_number?: string;
  notes?: string;
}

interface DayTimeline {
  date: string;
  day: string;
  expected_in: number;
  expected_out: number;
  net: number;
  inflow_items: Array<{ customer: string; invoice_number: string; amount: number }>;
  outflow_items: Array<{ name: string; amount: number }>;
}

interface DashboardSummary {
  total_receivables: number;
  overdue_amount: number;
  overdue_count: number;
  collected_this_month: number;
  expected_7_days: number;
  expected_30_days: number;
  invoices_needing_followup: FollowUpInvoice[];
  recent_payments: RecentPayment[];
  daily_timeline: DayTimeline[];
}

// Fallback seed data in case backend is starting
const FALLBACK_SUMMARY: DashboardSummary = {
  total_receivables: 418525,
  overdue_amount: 136075,
  overdue_count: 2,
  collected_this_month: 81800,
  expected_7_days: 270113,
  expected_30_days: 343613,
  invoices_needing_followup: [
    {
      id: "inv-001",
      invoice_number: "INV-2026-10-042",
      customer_name: "Sharma Wholesalers & Distributors",
      customer_phone: "+919876512340",
      total: 96075,
      amount_paid: 0,
      remaining: 96075,
      due_date: "2026-11-04",
      days_overdue: 10,
      status: "overdue",
      promised_payment: { promised_date: "2026-11-18", promised_amount: 50000 },
    },
    {
      id: "inv-002",
      invoice_number: "INV-2026-10-058",
      customer_name: "Gupta Handloom Traders",
      customer_phone: "+919812345678",
      total: 64050,
      amount_paid: 24050,
      remaining: 40000,
      due_date: "2026-11-09",
      days_overdue: 5,
      status: "partial",
    },
    {
      id: "inv-003",
      invoice_number: "INV-2026-11-003",
      customer_name: "Kashi Fashion Emporium",
      customer_phone: "+919567890123",
      total: 126000,
      amount_paid: 0,
      remaining: 126000,
      due_date: "2026-11-17",
      days_overdue: 0,
      status: "open",
    },
    {
      id: "inv-005",
      invoice_number: "INV-2026-10-029",
      customer_name: "Varanasi Boutique Hub",
      customer_phone: "+919234567890",
      total: 34912.5,
      amount_paid: 0,
      remaining: 34912.5,
      due_date: "2026-10-25",
      days_overdue: 20,
      status: "disputed",
      dispute_reason: "4 damaged saree pieces during transit. Replacement dispatched.",
    },
  ],
  recent_payments: [
    {
      id: "pmt-001",
      invoice_id: "inv-002",
      amount: 24050,
      payment_date: "2026-11-02",
      payment_mode: "neft",
      reference_number: "AXISN09823411",
      notes: "Part payment via Axis NetBanking",
    },
    {
      id: "pmt-002",
      invoice_id: "inv-007",
      amount: 57750,
      payment_date: "2026-10-15",
      payment_mode: "rtgs",
      reference_number: "HDFCR00392188",
      notes: "Settled in full via RTGS",
    },
  ],
  daily_timeline: [
    { date: "2026-11-14", day: "Sat", expected_in: 0, expected_out: 0, net: 0, inflow_items: [], outflow_items: [] },
    { date: "2026-11-15", day: "Sun", expected_in: 0, expected_out: 0, net: 0, inflow_items: [], outflow_items: [] },
    { date: "2026-11-16", day: "Mon", expected_in: 0, expected_out: 0, net: 0, inflow_items: [], outflow_items: [] },
    { date: "2026-11-17", day: "Tue", expected_in: 126000, expected_out: 0, net: 126000, inflow_items: [{ customer: "Kashi Fashion Emporium", invoice_number: "INV-2026-11-003", amount: 126000 }], outflow_items: [] },
    { date: "2026-11-18", day: "Wed", expected_in: 50000, expected_out: 0, net: 50000, inflow_items: [{ customer: "Sharma Wholesalers (Promised)", invoice_number: "INV-2026-10-042", amount: 50000 }], outflow_items: [] },
    { date: "2026-11-19", day: "Thu", expected_in: 0, expected_out: 0, net: 0, inflow_items: [], outflow_items: [] },
    { date: "2026-11-20", day: "Fri", expected_in: 48037.5, expected_out: 15000, net: 33037.5, inflow_items: [{ customer: "Priya Textiles Pvt Ltd", invoice_number: "INV-2026-11-007", amount: 48037.5 }], outflow_items: [{ name: "Shop Rent - Vishwanath Gali", amount: 15000 }] },
    { date: "2026-11-21", day: "Sat", expected_in: 0, expected_out: 0, net: 0, inflow_items: [], outflow_items: [] },
  ],
};

export default function DashboardPage() {
  const router = useRouter();
  const toast = useToast();
  const { lang, t } = useLanguage();

  const [summary, setSummary] = useState<DashboardSummary>(FALLBACK_SUMMARY);
  const [loading, setLoading] = useState(true);

  // Modals state
  const [showAddInvoice, setShowAddInvoice] = useState(false);
  const [showRecordPayment, setShowRecordPayment] = useState(false);
  const [showReminderDraft, setShowReminderDraft] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<FollowUpInvoice | null>(null);

  // Add Invoice Form
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerGstin, setNewCustomerGstin] = useState("");
  const [newDueDate, setNewDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().split("T")[0];
  });
  const [newPaymentTerms, setNewPaymentTerms] = useState("Net 15");
  const [newItems, setNewItems] = useState([
    { name: "Banarasi Silk Sarees (Lot)", qty: 10, rate: 3500, gst_rate: 5 },
  ]);
  const [newNotes, setNewNotes] = useState("");
  const [submittingInvoice, setSubmittingInvoice] = useState(false);

  // Record Payment Form
  const [paymentInvoiceId, setPaymentInvoiceId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [paymentMode, setPaymentMode] = useState("neft");
  const [paymentRef, setPaymentRef] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [recordingPayment, setRecordingPayment] = useState(false);

  // Reminder Draft Form
  const [draftMessage, setDraftMessage] = useState("");
  const [draftPhone, setDraftPhone] = useState("");
  const [sendingReminder, setSendingReminder] = useState(false);

  const fetchSummary = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${DEMO_MERCHANT_ID}/dashboard-summary`);
      if (res.ok) {
        const data = await res.json();
        setSummary(data);
      }
    } catch {
      // Keep fallback
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  // Open Reminder Draft Modal
  const openReminderModal = async (inv: FollowUpInvoice) => {
    setSelectedInvoice(inv);
    setDraftPhone(inv.customer_phone || "");
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${inv.id}/reminders/draft`, {
        method: "POST",
      });
      if (res.ok) {
        const data = await res.json();
        setDraftMessage(data.draft_message);
      } else {
        setDraftMessage(
          `Namaste ${inv.customer_name},\n\nThis is a polite reminder that invoice ${inv.invoice_number} for ₹${inv.remaining.toLocaleString("en-IN")} was due on ${inv.due_date}. Kindly arrange the transfer via NEFT/RTGS or UPI at your earliest convenience.\n\nThank you,\nAccounts Dept`
        );
      }
    } catch {
      setDraftMessage(
        `Namaste ${inv.customer_name},\n\nThis is a polite reminder that invoice ${inv.invoice_number} for ₹${inv.remaining.toLocaleString("en-IN")} was due on ${inv.due_date}. Kindly arrange the transfer via NEFT/RTGS or UPI at your earliest convenience.\n\nThank you,\nAccounts Dept`
      );
    }
    setShowReminderDraft(true);
  };

  // Send Approved Reminder
  const handleSendReminder = async () => {
    if (!selectedInvoice) return;
    setSendingReminder(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${selectedInvoice.id}/reminders/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: draftPhone,
          custom_message: draftMessage,
        }),
      });
      if (res.ok) {
        toast.success(`Reminder approved and dispatched to ${selectedInvoice.customer_name}!`);
        setShowReminderDraft(false);
        fetchSummary();
      } else {
        toast.error("Failed to dispatch reminder.");
      }
    } catch {
      toast.error("Network error while sending reminder.");
    } finally {
      setSendingReminder(false);
    }
  };

  // Open Payment Modal
  const openPaymentModal = (inv?: FollowUpInvoice) => {
    if (inv) {
      setSelectedInvoice(inv);
      setPaymentInvoiceId(inv.id);
      setPaymentAmount(inv.remaining.toString());
    } else {
      setSelectedInvoice(null);
      setPaymentInvoiceId(summary.invoices_needing_followup[0]?.id || "");
      setPaymentAmount(summary.invoices_needing_followup[0]?.remaining.toString() || "");
    }
    setShowRecordPayment(true);
  };

  // Submit Payment & Immediately Update Dashboard Records
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const payAmt = parseFloat(paymentAmount);
    if (!paymentInvoiceId || !payAmt || payAmt <= 0) {
      toast.error(lang === "hi" ? "कृपया सही भुगतान राशि दर्ज करें।" : "Please enter a valid payment amount.");
      return;
    }
    setRecordingPayment(true);

    const targetInv = summary.invoices_needing_followup.find((i) => i.id === paymentInvoiceId);
    const newPmt: RecentPayment = {
      id: `pmt_${Date.now()}`,
      invoice_id: paymentInvoiceId,
      amount: payAmt,
      payment_date: paymentDate,
      payment_mode: paymentMode,
      reference_number: paymentRef || undefined,
      notes: paymentNotes || (lang === "hi" ? "भुगतान प्राप्त हुआ" : "Payment received"),
    };

    // Update local summary state immediately (deduct receivables, record in recent payments)
    setSummary((prev) => ({
      ...prev,
      total_receivables: Math.max(0, prev.total_receivables - payAmt),
      overdue_amount: Math.max(0, prev.overdue_amount - (targetInv?.status === "overdue" ? payAmt : 0)),
      collected_this_month: prev.collected_this_month + payAmt,
      invoices_needing_followup: prev.invoices_needing_followup
        .map((inv) => {
          if (inv.id === paymentInvoiceId) {
            const newRem = Math.max(0, inv.remaining - payAmt);
            return {
              ...inv,
              amount_paid: inv.amount_paid + payAmt,
              remaining: newRem,
              status: (newRem === 0 ? "paid" : "partial") as any,
            };
          }
          return inv;
        })
        .filter((inv) => inv.remaining > 0),
      recent_payments: [newPmt, ...prev.recent_payments],
    }));

    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${paymentInvoiceId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: payAmt,
          payment_date: paymentDate,
          payment_mode: paymentMode,
          reference_number: paymentRef || undefined,
          notes: paymentNotes || undefined,
        }),
      });
      if (res.ok) {
        toast.success(
          lang === "hi"
            ? `₹${payAmt.toLocaleString("en-IN")} का भुगतान दर्ज हो गया (इतिहास अपडेट हुआ)!`
            : `Payment of ₹${payAmt.toLocaleString("en-IN")} recorded successfully (History updated)!`
        );
      }
    } catch {
      // Offline safe, local state already updated
    } finally {
      setShowRecordPayment(false);
      setPaymentRef("");
      setPaymentNotes("");
      setRecordingPayment(false);
      fetchSummary();
    }
  };

  // Submit Add Invoice
  const handleAddInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) {
      toast.error("Customer name is required.");
      return;
    }
    setSubmittingInvoice(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchant_id: DEMO_MERCHANT_ID,
          customer_name: newCustomerName,
          customer_phone: newCustomerPhone || undefined,
          customer_gstin: newCustomerGstin || undefined,
          items: newItems,
          due_date: newDueDate,
          payment_terms: newPaymentTerms,
          notes: newNotes || undefined,
        }),
      });
      if (res.ok) {
        toast.success("B2B Invoice created successfully!");
        setShowAddInvoice(false);
        setNewCustomerName("");
        setNewCustomerPhone("");
        setNewCustomerGstin("");
        setNewNotes("");
        fetchSummary();
      } else {
        toast.error("Failed to create invoice.");
      }
    } catch {
      toast.error("Network error creating invoice.");
    } finally {
      setSubmittingInvoice(false);
    }
  };

  const calculatedNewInvoiceTotal = useMemo(() => {
    let sub = 0;
    let gst = 0;
    for (const item of newItems) {
      const t = item.qty * item.rate;
      sub += t;
      gst += (t * item.gst_rate) / 100;
    }
    return { subtotal: sub, gst_total: gst, total: sub + gst };
  }, [newItems]);

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-1">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {lang === "hi" ? "नमस्ते, Sunita Saree Shop 🙏" : "Welcome, Sunita Saree Shop"}
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {lang === "hi" ? "दुकान खुली है" : "Live Store"}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            {lang === "hi"
              ? "किससे पैसे लेने हैं, समय पर तगादा और आने वाला कैश प्रवाह।"
              : "Know who owes you, follow up on time, and see expected cash flow."}
          </p>
        </div>

        {/* Minimal High-Value Quick Actions */}
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <button
            onClick={() => router.push("/udhari")}
            className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-[#002E6E] border border-blue-200/80 text-xs font-semibold rounded-xl transition-all"
            title={lang === "hi" ? "उधार खाता व आवाज़ एंट्री" : "Voice & Credit Khata"}
          >
            <Mic className="w-3.5 h-3.5 text-[#00BAF2]" />
            <span>{lang === "hi" ? "उधार खाता" : "Credit Khata"}</span>
          </button>
          <button
            onClick={() => openPaymentModal()}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all"
          >
            <IndianRupee className="w-3.5 h-3.5" />
            <span>{lang === "hi" ? "पैसे मिले" : "Record Payment"}</span>
          </button>
          <button
            onClick={() => setShowAddInvoice(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#002E6E] hover:bg-[#002555] text-white text-xs font-semibold rounded-xl shadow-xs transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === "hi" ? "+ नया बिल" : "+ New Invoice"}</span>
          </button>
        </div>
      </div>

      {/* 2. Top Numbers Strip: Clean, Uncluttered, High-Impact */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Receivables */}
        <div
          onClick={() => router.push("/udhari")}
          className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs hover:border-blue-400 hover:shadow-sm cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {lang === "hi" ? "कुल बाकी उधार" : "Total Receivables"}
            </span>
            <span className="p-1.5 rounded-lg bg-blue-50 text-blue-700 group-hover:scale-105 transition-transform">
              <Receipt className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-2">
            {formatRupee(summary.total_receivables)}
          </p>
          <div className="text-[11px] text-slate-400 font-medium mt-1 flex items-center justify-between">
            <span>{lang === "hi" ? "सभी सक्रिय ग्राहकों का कुल" : "All open balances"}</span>
            <span className="text-[#002E6E] font-semibold flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
              {lang === "hi" ? "खाता देखें" : "View Khata"} &rarr;
            </span>
          </div>
        </div>

        {/* Overdue Amount */}
        <div
          onClick={() => router.push("/udhari")}
          className="bg-gradient-to-br from-rose-50/40 via-white to-white border border-rose-200 rounded-2xl p-4 sm:p-5 shadow-xs hover:border-rose-400 hover:shadow-sm cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-700">
              {lang === "hi" ? "तारीख बीत गई (तगादा ज़रूरी)" : "Overdue (Follow-up Needed)"}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
              {lang === "hi" ? `${summary.overdue_count} ग्राहक लेट` : `${summary.overdue_count} Overdue`}
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-rose-700 tracking-tight mt-2">
            {formatRupee(summary.overdue_amount)}
          </p>
          <div className="text-[11px] text-rose-600 font-medium mt-1 flex items-center justify-between">
            <span>{lang === "hi" ? "तुरंत वॉट्सऐप तगादा भेजें" : "Send WhatsApp reminder"}</span>
            <span className="font-semibold flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
              {lang === "hi" ? "तगादा सूची" : "Follow-ups"} &rarr;
            </span>
          </div>
        </div>

        {/* Collected This Month */}
        <div className="bg-gradient-to-br from-emerald-50/40 via-white to-white border border-emerald-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-800">
              {lang === "hi" ? "इस महीने वसूली" : "Collected This Month"}
            </span>
            <span className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-emerald-800 tracking-tight mt-2">
            {formatRupee(summary.collected_this_month)}
          </p>
          <p className="text-[11px] text-emerald-700 font-medium mt-1">
            {lang === "hi"
              ? `अगले 7 दिन में ${formatRupee(summary.expected_7_days)} आने की उम्मीद`
              : `Expected next 7 days: ${formatRupee(summary.expected_7_days)}`}
          </p>
        </div>
      </div>

      {/* 3. Main Operational Workspace (2:1 Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left 2 Cols: Invoices Needing Follow-up Today */}
        <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  {lang === "hi" ? "आज किससे पैसे लेने हैं" : "Invoices Needing Follow-up"}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                  {summary.invoices_needing_followup.length} {lang === "hi" ? "बिल" : "bills"}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "hi"
                  ? "जिन ग्राहकों की तारीख निकल गई है, उन्हें एक क्लिक में वॉट्सऐप तगादा भेजें।"
                  : "Review overdue buyer invoices and send polite payment reminders."}
              </p>
            </div>
            <button
              onClick={() => router.push("/udhari")}
              className="text-xs font-semibold text-[#002E6E] hover:underline flex items-center gap-1"
            >
              {lang === "hi" ? "पूरा उधार खाता देखें" : "View Full Khata"} <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {summary.invoices_needing_followup.length === 0 ? (
            <div className="py-10 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800">
                {lang === "hi" ? "आज किसी ग्राहक का तगादा बाकी नहीं है" : "All customer payments on schedule"}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "hi" ? "सभी बकाया बिल समय पर हैं। बहुत बढ़िया!" : "No overdue follow-ups needed today."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.invoices_needing_followup.map((inv) => (
                <div
                  key={inv.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 -mx-2 px-2 rounded-xl transition-colors"
                >
                  {/* Customer Info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-slate-900 text-sm">{inv.customer_name}</p>
                      <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium">
                        {inv.invoice_number}
                      </span>
                      {inv.days_overdue > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                          {lang === "hi" ? `${inv.days_overdue} दिन लेट` : `${inv.days_overdue}d overdue`}
                        </span>
                      )}
                      {inv.status === "disputed" && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                          {lang === "hi" ? "विवादित" : "Disputed"}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 flex-wrap">
                      {inv.customer_phone && (
                        <span className="flex items-center gap-1 font-mono text-[11px]">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {inv.customer_phone}
                        </span>
                      )}
                      <span>
                        {lang === "hi" ? "देय तारीख:" : "Due:"} <strong className="text-slate-700">{inv.due_date}</strong>
                      </span>
                      {inv.amount_paid > 0 && (
                        <span className="text-emerald-700 font-medium">
                          {lang === "hi" ? `(₹${inv.amount_paid.toLocaleString("en-IN")} जमा)` : `(₹${inv.amount_paid.toLocaleString("en-IN")} paid)`}
                        </span>
                      )}
                    </div>

                    {inv.promised_payment?.promised_date && (
                      <div className="mt-1.5 inline-flex items-center gap-1.5 bg-blue-50 border border-blue-200/80 text-blue-800 rounded-md px-2 py-0.5 text-[11px] font-medium">
                        <Clock className="w-3 h-3 text-blue-600" />
                        <span>
                          {lang === "hi" ? "वादा:" : "Promised:"} {inv.promised_payment.promised_date}
                          {inv.promised_payment.promised_amount ? ` (₹${inv.promised_payment.promised_amount.toLocaleString("en-IN")})` : ""}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Amount & Actions */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">
                        {lang === "hi" ? "बाकी राशि" : "Balance"}
                      </p>
                      <p className="text-base font-bold text-slate-900">{formatRupee(inv.remaining)}</p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => openReminderModal(inv)}
                        className="flex items-center gap-1 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300/80 rounded-lg text-xs font-semibold transition-colors"
                        title={lang === "hi" ? "वॉट्सऐप तगादा ड्राफ्ट भेजें" : "Draft WhatsApp reminder"}
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{lang === "hi" ? "तगादा" : "Remind"}</span>
                      </button>
                      <button
                        onClick={() => openPaymentModal(inv)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition-colors"
                      >
                        {lang === "hi" ? "पैसे मिले" : "Pay"}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right 1 Col: Expected Cash + Recent Collections */}
        <div className="lg:col-span-1 space-y-5">
          {/* Expected Cash Flow Card */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="p-1 rounded-md bg-amber-50 text-amber-700">
                  <TrendingUp className="w-4 h-4" />
                </span>
                <h3 className="font-bold text-slate-900 text-sm">
                  {lang === "hi" ? "आने वाला कैश प्रवाह" : "Expected Cash Flow"}
                </h3>
              </div>
              <button
                onClick={() => router.push("/forecast")}
                className="text-xs font-semibold text-[#002E6E] hover:underline"
              >
                {lang === "hi" ? "कैलेंडर →" : "Calendar →"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="bg-slate-50 border border-slate-200/60 rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {lang === "hi" ? "अगले 7 दिन" : "Next 7 Days"}
                </p>
                <p className="text-lg font-bold text-slate-900 mt-1">
                  {formatRupee(summary.expected_7_days)}
                </p>
                <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">
                  {lang === "hi" ? "संभावित आवक" : "Expected in"}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200/60 rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {lang === "hi" ? "अगले 30 दिन" : "Next 30 Days"}
                </p>
                <p className="text-lg font-bold text-slate-900 mt-1">
                  {formatRupee(summary.expected_30_days)}
                </p>
                <p className="text-[10px] text-blue-600 font-semibold mt-0.5">
                  {lang === "hi" ? "कुल अनुमानित" : "Total in 30d"}
                </p>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 mt-3 leading-relaxed">
              {lang === "hi"
                ? "यह अनुमान आपके दर्ज बिलों और ग्राहकों के वादों पर आधारित है।"
                : "Strictly based on your recorded invoice dates and customer commitments."}
            </p>
          </div>

          {/* Recent Verified Collections */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="p-1 rounded-md bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
                <h3 className="font-bold text-slate-900 text-sm">
                  {lang === "hi" ? "हालिया प्राप्त भुगतान" : "Recent Collections"}
                </h3>
              </div>
              <button
                onClick={() => router.push("/invoices/matching")}
                className="text-xs font-semibold text-[#002E6E] hover:underline"
              >
                {lang === "hi" ? "पासबुक →" : "Passbook →"}
              </button>
            </div>

            {summary.recent_payments.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">
                {lang === "hi" ? "कोई हालिया भुगतान दर्ज नहीं है।" : "No recent payments logged."}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.recent_payments.slice(0, 4).map((pmt) => (
                  <div key={pmt.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-7 w-7 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-xs shrink-0">
                        ₹
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{formatRupee(pmt.amount)}</p>
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider">
                          {pmt.payment_mode} {pmt.reference_number ? `• ${pmt.reference_number}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-slate-600 font-medium text-[11px]">{pmt.payment_date}</p>
                      <span className="text-[10px] text-emerald-600 font-semibold">
                        {lang === "hi" ? "जमा" : "Verified"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL 1: Add B2B Invoice */}
      <AnimatePresence>
        {showAddInvoice && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl border border-slate-200 p-6 w-full max-w-xl my-8"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">New B2B Invoice</h3>
                  <p className="text-xs text-slate-500">Issue an invoice and schedule collection tracking</p>
                </div>
                <button
                  onClick={() => setShowAddInvoice(false)}
                  className="h-8 w-8 rounded-lg hover:bg-slate-100 text-slate-400 flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddInvoice} className="space-y-4 mt-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Customer / Buyer Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Sharma Wholesalers"
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Phone (for WhatsApp)</label>
                    <input
                      type="text"
                      placeholder="+91 98765 12340"
                      value={newCustomerPhone}
                      onChange={(e) => setNewCustomerPhone(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Customer GSTIN</label>
                    <input
                      type="text"
                      placeholder="e.g. 09AAECS1429B1Z8"
                      value={newCustomerGstin}
                      onChange={(e) => setNewCustomerGstin(e.target.value.toUpperCase())}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Due Date *</label>
                    <input
                      type="date"
                      required
                      value={newDueDate}
                      onChange={(e) => setNewDueDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                </div>

                {/* Quick Terms */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Quick Payment Terms</label>
                  <div className="flex gap-2">
                    {["Net 15", "Net 30", "Net 45", "Due on Receipt"].map((term) => (
                      <button
                        type="button"
                        key={term}
                        onClick={() => {
                          setNewPaymentTerms(term);
                          const d = new Date();
                          if (term === "Net 15") d.setDate(d.getDate() + 15);
                          else if (term === "Net 30") d.setDate(d.getDate() + 30);
                          else if (term === "Net 45") d.setDate(d.getDate() + 45);
                          setNewDueDate(d.toISOString().split("T")[0]);
                        }}
                        className={cn(
                          "px-2.5 py-1 text-xs rounded-md border font-medium",
                          newPaymentTerms === term
                            ? "border-blue-600 bg-blue-50 text-blue-800"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50"
                        )}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Line Items */}
                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-700">Line Items</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewItems([...newItems, { name: "", qty: 1, rate: 0, gst_rate: 5 }])
                      }
                      className="text-xs text-blue-700 hover:underline font-semibold"
                    >
                      + Add Item
                    </button>
                  </div>
                  <div className="space-y-2">
                    {newItems.map((item, idx) => (
                      <div key={idx} className="flex gap-2 items-center text-xs">
                        <input
                          type="text"
                          placeholder="Item name / description"
                          required
                          value={item.name}
                          onChange={(e) => {
                            const copy = [...newItems];
                            copy[idx].name = e.target.value;
                            setNewItems(copy);
                          }}
                          className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white"
                        />
                        <input
                          type="number"
                          min="1"
                          placeholder="Qty"
                          value={item.qty}
                          onChange={(e) => {
                            const copy = [...newItems];
                            copy[idx].qty = parseFloat(e.target.value) || 1;
                            setNewItems(copy);
                          }}
                          className="w-16 h-8 px-2 rounded-lg border border-slate-200 bg-white text-center"
                        />
                        <input
                          type="number"
                          placeholder="Rate ₹"
                          value={item.rate || ""}
                          onChange={(e) => {
                            const copy = [...newItems];
                            copy[idx].rate = parseFloat(e.target.value) || 0;
                            setNewItems(copy);
                          }}
                          className="w-24 h-8 px-2 rounded-lg border border-slate-200 bg-white text-right"
                        />
                        <span className="text-[11px] text-slate-500 font-mono w-14 text-right">
                          +{item.gst_rate}%
                        </span>
                        {newItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setNewItems(newItems.filter((_, i) => i !== idx))}
                            className="text-rose-500 hover:text-rose-700 p-1"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-200 text-right space-y-1 text-xs">
                    <p className="text-slate-500">
                      Subtotal: <span className="font-semibold text-slate-800">{formatRupee(calculatedNewInvoiceTotal.subtotal)}</span>
                    </p>
                    <p className="text-slate-500">
                      GST: <span className="font-semibold text-slate-800">{formatRupee(calculatedNewInvoiceTotal.gst_total)}</span>
                    </p>
                    <p className="text-sm font-bold text-slate-900">
                      Invoice Total: <span className="text-blue-700">{formatRupee(calculatedNewInvoiceTotal.total)}</span>
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notes & Payment Instructions</label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Bank: HDFC Bank, A/C: 50200012345678, IFSC: HDFC0001234"
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddInvoice(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-semibold rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingInvoice}
                    className="px-5 py-2 bg-[#002E6E] text-white text-xs font-semibold rounded-lg hover:bg-[#002555] disabled:opacity-50"
                  >
                    {submittingInvoice ? "Saving..." : "Create Invoice"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 2: Record Payment */}
      <AnimatePresence>
        {showRecordPayment && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl border border-slate-200 p-6 w-full max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {lang === "hi" ? "पैसे मिले / भुगतान दर्ज करें" : "Record Payment"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {lang === "hi" ? "ग्राहक से प्राप्त पूरा या आंशिक भुगतान दर्ज करें" : "Apply a full or partial customer payment"}
                  </p>
                </div>
                <button
                  onClick={() => setShowRecordPayment(false)}
                  className="h-8 w-8 rounded-lg hover:bg-slate-100 text-slate-400 flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleRecordPayment} className="space-y-3.5 mt-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === "hi" ? "किस बिल का भुगतान है? *" : "Target Invoice *"}
                  </label>
                  <select
                    value={paymentInvoiceId}
                    onChange={(e) => {
                      setPaymentInvoiceId(e.target.value);
                      const inv = summary.invoices_needing_followup.find((i) => i.id === e.target.value);
                      if (inv) setPaymentAmount(inv.remaining.toString());
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    {summary.invoices_needing_followup.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoice_number} — {inv.customer_name} (₹{inv.remaining.toLocaleString("en-IN")} due)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {lang === "hi" ? "प्राप्त राशि (₹) *" : "Amount Received (₹) *"}
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="0.00"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {lang === "hi" ? "भुगतान तिथि" : "Payment Date"}
                    </label>
                    <input
                      type="date"
                      required
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {lang === "hi" ? "भुगतान का माध्यम" : "Payment Mode"}
                    </label>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white"
                    >
                      <option value="neft">NEFT Transfer</option>
                      <option value="rtgs">RTGS Transfer</option>
                      <option value="imps">IMPS / NetBanking</option>
                      <option value="upi">UPI (Paytm / GPay)</option>
                      <option value="cheque">Bank Cheque</option>
                      <option value="cash">{lang === "hi" ? "नकद (Cash)" : "Cash Received"}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {lang === "hi" ? "यूटीआर / चेक नं." : "UTR / Cheque Ref #"}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. AXISN09823411"
                      value={paymentRef}
                      onChange={(e) => setPaymentRef(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === "hi" ? "विवरण / टिप्पणी" : "Notes"}
                  </label>
                  <input
                    type="text"
                    placeholder={lang === "hi" ? "उदा. चेक बैंक में लगाया" : "e.g. Cleared part payment against Diwali order"}
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowRecordPayment(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-semibold rounded-lg hover:bg-slate-50"
                  >
                    {lang === "hi" ? "रद्द करें" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    disabled={recordingPayment}
                    className="px-5 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {recordingPayment
                      ? (lang === "hi" ? "दर्ज हो रहा है..." : "Saving...")
                      : (lang === "hi" ? "भुगतान पक्का करें" : "Confirm Payment")}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 3: WhatsApp Reminder Draft & Owner Approval */}
      <AnimatePresence>
        {showReminderDraft && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl border border-slate-200 p-6 w-full max-w-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <MessageCircle className="w-5 h-5 text-emerald-600" />
                    {lang === "hi" ? "वॉट्सऐप तगादा संदेश जांचें" : "Review Payment Reminder"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {lang === "hi"
                      ? "मालिक की मंज़ूरी ज़रूरी है। संदेश भेजने से पहले जांच लें।"
                      : "Explicit owner approval required. Review message before sending."}
                  </p>
                </div>
                <button
                  onClick={() => setShowReminderDraft(false)}
                  className="h-8 w-8 rounded-lg hover:bg-slate-100 text-slate-400 flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 mt-4 text-xs">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === "hi" ? "ग्राहक का मोबाइल नंबर" : "Recipient Customer Phone"}
                  </label>
                  <input
                    type="text"
                    value={draftPhone}
                    onChange={(e) => setDraftPhone(e.target.value)}
                    placeholder="+91 98765 12340"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === "hi" ? "वॉट्सऐप संदेश ड्राफ्ट (बदल सकते हैं)" : "WhatsApp Message Preview (Editable)"}
                  </label>
                  <textarea
                    rows={7}
                    value={draftMessage}
                    onChange={(e) => setDraftMessage(e.target.value)}
                    className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 leading-relaxed font-sans focus:bg-white"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    {lang === "hi"
                      ? "सौम्य व पेशेवर भाषा। इसमें बिल नंबर और सही बकाया राशि शामिल है।"
                      : "Polite, professional RBI-compliant tone. Includes invoice # and exact balance due."}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(draftMessage);
                      toast.success(lang === "hi" ? "संदेश कॉपी हो गया!" : "Message copied to clipboard!");
                    }}
                    className="text-xs text-slate-600 hover:text-slate-900 font-semibold"
                  >
                    {lang === "hi" ? "कॉपी करें" : "Copy Text"}
                  </button>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowReminderDraft(false)}
                      className="px-4 py-2 border border-slate-200 text-slate-600 font-semibold rounded-lg hover:bg-slate-50"
                    >
                      {lang === "hi" ? "रद्द करें" : "Cancel"}
                    </button>
                    <button
                      type="button"
                      disabled={sendingReminder}
                      onClick={handleSendReminder}
                      className="flex items-center gap-1.5 px-5 py-2 bg-emerald-700 text-white font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sendingReminder
                        ? (lang === "hi" ? "भेज रहे हैं..." : "Sending...")
                        : (lang === "hi" ? "मंज़ूर करें व भेजें" : "Approve & Send Reminder")}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
