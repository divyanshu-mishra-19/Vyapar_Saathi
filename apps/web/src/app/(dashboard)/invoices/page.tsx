"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { formatINR, DEMO_MERCHANT_ID, API_BASE_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useToast } from "@/contexts/ToastContext";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  Receipt,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  FileSpreadsheet,
  Building2,
  Phone,
  Mail,
  FileText,
  CreditCard,
  Send,
  Calendar,
  X,
  ExternalLink,
  Printer,
  ChevronRight,
  MessageCircle,
  HelpCircle,
  Mic,
  Tag,
  Paperclip,
  Check,
} from "lucide-react";

// Format currency as ₹1,25,000
function formatRupee(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  const formatted = abs.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  return `${sign}₹${formatted}`;
}

interface InvoiceItem {
  name: string;
  qty: number;
  rate: number;
  gst_rate: number;
  item_total: number;
  gst_amount: number;
  total_with_gst: number;
}

interface InvoicePayment {
  id: string;
  invoice_id: string;
  amount: number;
  payment_date: string;
  payment_mode: string;
  reference_number?: string;
  notes?: string;
}

interface InvoiceTimelineEvent {
  id: string;
  event_type: string;
  title: string;
  description: string;
  channel?: string;
  promised_date?: string;
  promised_amount?: number;
  created_by?: string;
  created_at: string;
}

interface B2BInvoice {
  id: string;
  merchant_id: string;
  invoice_number: string;
  customer_name: string;
  customer_phone?: string;
  customer_email?: string;
  customer_gstin?: string;
  items_parsed?: InvoiceItem[];
  subtotal: number;
  gst_total: number;
  cgst: number;
  sgst: number;
  igst: number;
  discount_pct?: number;
  discount_amount?: number;
  total: number;
  amount_paid: number;
  remaining: number;
  status: "open" | "partial" | "overdue" | "disputed" | "paid";
  issue_date: string;
  due_date: string;
  payment_terms: string;
  days_overdue: number;
  is_overdue: boolean;
  dispute_reason?: string;
  notes?: string;
  attachment_name?: string;
  promised_payment?: InvoiceTimelineEvent;
  last_follow_up?: InvoiceTimelineEvent;
  payments?: InvoicePayment[];
  timeline?: InvoiceTimelineEvent[];
  created_at: string;
}

const FALLBACK_INVOICES: B2BInvoice[] = [
  {
    id: "inv-001",
    merchant_id: DEMO_MERCHANT_ID,
    invoice_number: "INV-2026-10-042",
    customer_name: "Sharma Wholesalers & Distributors",
    customer_phone: "+919876512340",
    customer_email: "ramesh@sharmawholesalers.in",
    customer_gstin: "09AAECS1429B1Z8",
    issue_date: "2026-10-15",
    due_date: "2026-11-04",
    payment_terms: "Net 20",
    items_parsed: [
      { name: "Pure Banarasi Katan Silk Sarees", qty: 15, rate: 4500, gst_rate: 5, item_total: 67500, gst_amount: 3375, total_with_gst: 70875 },
      { name: "Chanderi Cotton Brocade Sarees", qty: 20, rate: 1200, gst_rate: 5, item_total: 24000, gst_amount: 1200, total_with_gst: 25200 },
    ],
    subtotal: 91500,
    gst_total: 4575,
    cgst: 2287.5,
    sgst: 2287.5,
    igst: 0,
    total: 96075,
    amount_paid: 0,
    remaining: 96075,
    status: "overdue",
    days_overdue: 10,
    is_overdue: true,
    notes: "Delivery via Varanasi Cargo. Payment terms Net 20.",
    attachment_name: "Sharma_Oct_PO_Signed.pdf",
    promised_payment: {
      id: "tl-003",
      event_type: "promise_to_pay",
      title: "Promise to Pay Recorded",
      description: "Ramesh ji promised payment of ₹50,000 on 18 Nov via NEFT",
      promised_date: "2026-11-18",
      promised_amount: 50000,
      created_at: "2026-11-12T16:00:00",
    },
    created_at: "2026-10-15T10:30:00",
  },
  {
    id: "inv-002",
    merchant_id: DEMO_MERCHANT_ID,
    invoice_number: "INV-2026-10-058",
    customer_name: "Gupta Handloom Traders",
    customer_phone: "+919812345678",
    customer_email: "anil@guptahandloom.com",
    customer_gstin: "09AABCG3312C1Z4",
    issue_date: "2026-10-25",
    due_date: "2026-11-09",
    payment_terms: "Net 15",
    items_parsed: [
      { name: "Semi-Stitched Georgette Suits", qty: 40, rate: 1500, gst_rate: 5, item_total: 60000, gst_amount: 3000, total_with_gst: 63000 },
    ],
    subtotal: 61000,
    gst_total: 3050,
    cgst: 1525,
    sgst: 1525,
    igst: 0,
    total: 64050,
    amount_paid: 24050,
    remaining: 40000,
    status: "partial",
    days_overdue: 5,
    is_overdue: true,
    notes: "Advance ₹24,050 received. Balance ₹40,000 due.",
    attachment_name: "Challan_GH_058.pdf",
    created_at: "2026-10-25T11:15:00",
  },
  {
    id: "inv-003",
    merchant_id: DEMO_MERCHANT_ID,
    invoice_number: "INV-2026-11-003",
    customer_name: "Kashi Fashion Emporium",
    customer_phone: "+919567890123",
    customer_email: "accounts@kashifashion.in",
    customer_gstin: "09AAGCK8821D1Z1",
    issue_date: "2026-11-02",
    due_date: "2026-11-17",
    payment_terms: "Net 15",
    items_parsed: [
      { name: "Bridal Organza Zari Sarees", qty: 10, rate: 12000, gst_rate: 5, item_total: 120000, gst_amount: 6000, total_with_gst: 126000 },
    ],
    subtotal: 120000,
    gst_total: 6000,
    cgst: 3000,
    sgst: 3000,
    igst: 0,
    total: 126000,
    amount_paid: 0,
    remaining: 126000,
    status: "open",
    days_overdue: 0,
    is_overdue: false,
    notes: "Wedding season bulk order. Verified GSTIN.",
    attachment_name: "Kashi_Wedding_Order.pdf",
    created_at: "2026-11-02T14:00:00",
  },
  {
    id: "inv-004",
    merchant_id: DEMO_MERCHANT_ID,
    invoice_number: "INV-2026-11-007",
    customer_name: "Priya Textiles Pvt Ltd",
    customer_phone: "+919988776655",
    customer_email: "priya@priyatextiles.co.in",
    customer_gstin: "09AAACP4412K1Z9",
    issue_date: "2026-11-05",
    due_date: "2026-11-20",
    payment_terms: "Net 15",
    items_parsed: [
      { name: "Raw Tussar Silk Fabric (Meters)", qty: 100, rate: 450, gst_rate: 5, item_total: 45000, gst_amount: 2250, total_with_gst: 47250 },
    ],
    subtotal: 45750,
    gst_total: 2287.5,
    cgst: 1143.75,
    sgst: 1143.75,
    igst: 0,
    total: 48037.5,
    amount_paid: 0,
    remaining: 48037.5,
    status: "open",
    days_overdue: 0,
    is_overdue: false,
    notes: "Regular wholesaler. Expected RTGS transfer on due date.",
    attachment_name: "Priya_Tax_Invoice_007.pdf",
    created_at: "2026-11-05T09:45:00",
  },
  {
    id: "inv-005",
    merchant_id: DEMO_MERCHANT_ID,
    invoice_number: "INV-2026-10-029",
    customer_name: "Varanasi Boutique Hub",
    customer_phone: "+919234567890",
    customer_email: "contact@varanasiboutique.com",
    customer_gstin: "09AABCA7712E1Z2",
    issue_date: "2026-10-10",
    due_date: "2026-10-25",
    payment_terms: "Net 15",
    items_parsed: [
      { name: "Printed Crepe Silk Sarees", qty: 35, rate: 950, gst_rate: 5, item_total: 33250, gst_amount: 1662.5, total_with_gst: 34912.5 },
    ],
    subtotal: 33250,
    gst_total: 1662.5,
    cgst: 831.25,
    sgst: 831.25,
    igst: 0,
    total: 34912.5,
    amount_paid: 0,
    remaining: 34912.5,
    status: "disputed",
    days_overdue: 20,
    is_overdue: true,
    dispute_reason: "Buyer reported 4 damaged saree pieces during transit. Replacement dispatched.",
    notes: "Debit note under discussion.",
    attachment_name: "Damage_Report_VBH.jpg",
    created_at: "2026-10-10T16:20:00",
  },
  {
    id: "inv-007",
    merchant_id: DEMO_MERCHANT_ID,
    invoice_number: "INV-2026-10-015",
    customer_name: "Rajesh Retail Mart",
    customer_phone: "+919123456789",
    customer_gstin: "09AABCR1122M1Z5",
    issue_date: "2026-10-01",
    due_date: "2026-10-15",
    payment_terms: "Net 14",
    items_parsed: [
      { name: "Festival Silk Dupattas", qty: 50, rate: 1100, gst_rate: 5, item_total: 55000, gst_amount: 2750, total_with_gst: 57750 },
    ],
    subtotal: 55000,
    gst_total: 2750,
    cgst: 1375,
    sgst: 1375,
    igst: 0,
    total: 57750,
    amount_paid: 57750,
    remaining: 0,
    status: "paid",
    days_overdue: 0,
    is_overdue: false,
    notes: "Settled via RTGS.",
    created_at: "2026-10-01T13:00:00",
  },
];

export default function InvoicesPage() {
  const router = useRouter();
  const toast = useToast();
  const { lang, t } = useLanguage();

  const [invoices, setInvoices] = useState<B2BInvoice[]>(FALLBACK_INVOICES);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dueFilter, setDueFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("dueDateAsc");

  // Drawer & Modals
  const [selectedInvoice, setSelectedInvoice] = useState<B2BInvoice | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showAddInvoice, setShowAddInvoice] = useState(false);
  const [showRecordPayment, setShowRecordPayment] = useState(false);
  const [showReminderDraft, setShowReminderDraft] = useState(false);
  const [showPromiseModal, setShowPromiseModal] = useState(false);
  const [showDisputeModal, setShowDisputeModal] = useState(false);

  // Payment Form
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [payMode, setPayMode] = useState("bank_transfer");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Reminder Draft Form
  const [draftPhone, setDraftPhone] = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [sendingReminder, setSendingReminder] = useState(false);

  // Promise Form
  const [promiseDate, setPromiseDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().split("T")[0];
  });
  const [promiseAmount, setPromiseAmount] = useState("");
  const [promiseNotes, setPromiseNotes] = useState("");
  const [submittingPromise, setSubmittingPromise] = useState(false);

  // Dispute Form
  const [disputeReason, setDisputeReason] = useState("");
  const [submittingDispute, setSubmittingDispute] = useState(false);

  // Add Invoice Form
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerEmail, setNewCustomerEmail] = useState("");
  const [newCustomerGstin, setNewCustomerGstin] = useState("");
  const [newDueDate, setNewDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split("T")[0];
  });
  const [newPaymentTerms, setNewPaymentTerms] = useState("Net 30");
  const [newNotes, setNewNotes] = useState("");
  const [newItems, setNewItems] = useState([
    { name: "Handloom Cotton Fabrics (Lot)", qty: 20, rate: 2500, gst_rate: 5 },
  ]);
  const [isVoicePrefill, setIsVoicePrefill] = useState(false);
  const [submittingInvoice, setSubmittingInvoice] = useState(false);

  // Fetch Invoices
  const fetchInvoices = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${DEMO_MERCHANT_ID}`);
      if (res.ok) {
        const data = await res.json();
        if (data.invoices && Array.isArray(data.invoices)) {
          setInvoices(data.invoices);
        }
      }
    } catch {
      // Keep fallback
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  // Open full detail drawer
  const openInvoiceDetail = async (inv: B2BInvoice) => {
    setSelectedInvoice(inv);
    setDrawerOpen(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${DEMO_MERCHANT_ID}/${inv.id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedInvoice(data.invoice);
      }
    } catch {
      // Use existing inv object
    }
  };

  // Filter & Sort Logic
  const filteredInvoices = useMemo(() => {
    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];
    const nextWeek = new Date(today.getTime() + 7 * 86400000).toISOString().split("T")[0];
    const nextMonth = new Date(today.getTime() + 30 * 86400000).toISOString().split("T")[0];

    return invoices
      .filter((inv) => {
        // Status filter
        if (statusFilter !== "all" && inv.status !== statusFilter) return false;

        // Due date filter
        if (dueFilter === "overdue" && inv.status !== "overdue") return false;
        if (dueFilter === "week" && (inv.due_date > nextWeek || inv.due_date < todayStr)) return false;
        if (dueFilter === "month" && (inv.due_date > nextMonth || inv.due_date < todayStr)) return false;

        // Search query
        if (search.trim()) {
          const q = search.toLowerCase().trim();
          const nameMatch = inv.customer_name?.toLowerCase().includes(q);
          const numMatch = inv.invoice_number?.toLowerCase().includes(q);
          const gstinMatch = inv.customer_gstin?.toLowerCase().includes(q);
          if (!nameMatch && !numMatch && !gstinMatch) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "dueDateAsc") return a.due_date.localeCompare(b.due_date);
        if (sortBy === "dueDateDesc") return b.due_date.localeCompare(a.due_date);
        if (sortBy === "balanceDesc") return b.remaining - a.remaining;
        if (sortBy === "issueDateDesc") return b.issue_date.localeCompare(a.issue_date);
        return 0;
      });
  }, [invoices, statusFilter, dueFilter, search, sortBy]);

  // Summary Metrics
  const summaryMetrics = useMemo(() => {
    const totalOutstanding = invoices.reduce((sum, i) => sum + (i.status !== "paid" ? i.remaining : 0), 0);
    const overdueTotal = invoices.reduce((sum, i) => sum + (i.status === "overdue" ? i.remaining : 0), 0);
    const overdueCount = invoices.filter((i) => i.status === "overdue").length;
    const paidTotal = invoices.reduce((sum, i) => sum + (i.amount_paid || 0), 0);
    return { totalOutstanding, overdueTotal, overdueCount, paidTotal };
  }, [invoices]);

  // Handle Record Payment & Immediately Update Invoice Detail History
  const submitRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    const amountNum = parseFloat(payAmount);
    if (!amountNum || amountNum <= 0) {
      toast.error(lang === "hi" ? "कृपया सही राशि दर्ज करें।" : "Please enter a valid amount.");
      return;
    }
    setSubmittingPayment(true);

    // Update local state immediately
    const newPaid = selectedInvoice.amount_paid + amountNum;
    const newRemaining = Math.max(0, selectedInvoice.total - newPaid);
    const newStatus = (newRemaining === 0 ? "paid" : "partial") as any;
    const newPaymentRecord: InvoicePayment = {
      id: `pmt_${Date.now()}`,
      invoice_id: selectedInvoice.id,
      amount: amountNum,
      payment_date: payDate,
      payment_mode: payMode,
      reference_number: payRef || undefined,
      notes: payNotes || (lang === "hi" ? "भुगतान प्राप्त हुआ" : "Payment received"),
    };
    const updatedInv: B2BInvoice = {
      ...selectedInvoice,
      amount_paid: newPaid,
      remaining: newRemaining,
      status: newStatus,
      payments: [newPaymentRecord, ...(selectedInvoice.payments || [])],
    };

    setSelectedInvoice(updatedInv);
    setInvoices((prev) => prev.map((inv) => (inv.id === selectedInvoice.id ? updatedInv : inv)));

    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${selectedInvoice.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amountNum,
          payment_date: payDate,
          payment_mode: payMode,
          reference_number: payRef || undefined,
          notes: payNotes || undefined,
        }),
      });
      if (res.ok) {
        toast.success(
          lang === "hi"
            ? `${formatRupee(amountNum)} का भुगतान दर्ज हुआ (इतिहास अपडेट)!`
            : `Payment of ${formatRupee(amountNum)} recorded (History updated)!`
        );
      }
    } catch {
      // Offline safe, local state already updated
    } finally {
      setShowRecordPayment(false);
      setPayRef("");
      setPayNotes("");
      setSubmittingPayment(false);
      fetchInvoices();
    }
  };

  // Handle WhatsApp Reminder Draft
  const openReminderForInvoice = async (inv: B2BInvoice) => {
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

  const submitSendReminder = async () => {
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
        toast.success("Reminder approved and dispatched!");
        setShowReminderDraft(false);
        fetchInvoices();
        openInvoiceDetail(selectedInvoice);
      } else {
        toast.error("Failed to dispatch reminder.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setSendingReminder(false);
    }
  };

  // Handle Promise to Pay
  const submitPromise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    setSubmittingPromise(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${selectedInvoice.id}/promise`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promised_date: promiseDate,
          promised_amount: promiseAmount ? parseFloat(promiseAmount) : undefined,
          notes: promiseNotes || undefined,
        }),
      });
      if (res.ok) {
        toast.success(`Promise to pay recorded for ${promiseDate}!`);
        setShowPromiseModal(false);
        fetchInvoices();
        openInvoiceDetail(selectedInvoice);
      } else {
        toast.error("Failed to record promise.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setSubmittingPromise(false);
    }
  };

  // Handle Dispute
  const submitDispute = async (isDisputed: boolean) => {
    if (!selectedInvoice) return;
    setSubmittingDispute(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${selectedInvoice.id}/dispute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          disputed: isDisputed,
          dispute_reason: isDisputed ? disputeReason : undefined,
        }),
      });
      if (res.ok) {
        toast.success(isDisputed ? "Invoice marked as disputed." : "Dispute resolved!");
        setShowDisputeModal(false);
        fetchInvoices();
        openInvoiceDetail(selectedInvoice);
      } else {
        toast.error("Failed to update dispute status.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setSubmittingDispute(false);
    }
  };

  // Add Invoice
  const submitCreateInvoice = async (e: React.FormEvent) => {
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
          customer_email: newCustomerEmail || undefined,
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
        setIsVoicePrefill(false);
        fetchInvoices();
      } else {
        toast.error("Failed to create invoice.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setSubmittingInvoice(false);
    }
  };

  // Voice Prefill Simulator
  const handleVoicePrefill = () => {
    setIsVoicePrefill(true);
    setNewCustomerName("Varanasi Silk Emporium");
    setNewCustomerPhone("+919876543210");
    setNewCustomerGstin("09AABCV8811D1Z5");
    setNewItems([
      { name: "Organza Zari Sarees (Red & Gold)", qty: 12, rate: 4200, gst_rate: 5 },
      { name: "Raw Silk Stoles", qty: 25, rate: 800, gst_rate: 5 },
    ]);
    const d = new Date();
    d.setDate(d.getDate() + 20);
    setNewDueDate(d.toISOString().split("T")[0]);
    setNewPaymentTerms("Net 20");
    setNewNotes("Delivery scheduled via BlueDart. Payment via NEFT.");
    toast.info("Voice transcript extracted! Please review all fields before saving.");
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Receivables & Invoices</h1>
          <p className="text-sm text-slate-600 mt-1 font-medium">
            Search, track, and collect B2B customer invoices.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <button
            onClick={() => setShowAddInvoice(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-[#002E6E] text-white text-xs font-semibold rounded-xl hover:bg-[#002555] shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            Create Invoice
          </button>
          <button
            onClick={() => router.push("/invoices/matching")}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-all"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Match Bank Statement
          </button>
        </div>
      </div>

      {/* 2. Overview Strip (Strong contrast, clear figures) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <div>
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Receivables</span>
          <p className="text-xl font-bold text-slate-900 mt-1">{formatRupee(summaryMetrics.totalOutstanding)}</p>
          <p className="text-[11px] text-slate-500">Uncollected B2B balances</p>
        </div>
        <div className="border-l border-slate-100 pl-4">
          <span className="text-[11px] font-semibold text-rose-700 uppercase tracking-wider">Overdue Balance</span>
          <p className="text-xl font-bold text-rose-700 mt-1">{formatRupee(summaryMetrics.overdueTotal)}</p>
          <p className="text-[11px] text-rose-600 font-medium">{summaryMetrics.overdueCount} overdue invoices</p>
        </div>
        <div className="border-l border-slate-100 pl-4">
          <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider">Total Collected</span>
          <p className="text-xl font-bold text-emerald-800 mt-1">{formatRupee(summaryMetrics.paidTotal)}</p>
          <p className="text-[11px] text-emerald-600">Verified settlements</p>
        </div>
        <div className="border-l border-slate-100 pl-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Active Invoices</span>
          <p className="text-xl font-bold text-slate-900 mt-1">{invoices.length}</p>
          <p className="text-[11px] text-slate-500">Invoices on record</p>
        </div>
      </div>

      {/* 3. Search & Multi-Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by customer name, invoice number, or GSTIN..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-9 pl-9 pr-4 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:bg-white"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Due date filter */}
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={dueFilter}
              onChange={(e) => setDueFilter(e.target.value)}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 font-medium"
            >
              <option value="all">All Due Dates</option>
              <option value="overdue">Overdue Only</option>
              <option value="week">Due in Next 7 Days</option>
              <option value="month">Due in Next 30 Days</option>
            </select>
          </div>

          {/* Sort */}
          <div className="flex items-center gap-2">
            <ArrowUpDown className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 font-medium"
            >
              <option value="dueDateAsc">Sort: Due Date (Earliest)</option>
              <option value="dueDateDesc">Sort: Due Date (Latest)</option>
              <option value="balanceDesc">Sort: Highest Balance Due</option>
              <option value="issueDateDesc">Sort: Issue Date (Newest)</option>
            </select>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-slate-100 text-xs">
          {[
            { id: "all", label: "All Invoices", count: invoices.length },
            { id: "overdue", label: "Overdue", count: invoices.filter((i) => i.status === "overdue").length, color: "text-rose-700" },
            { id: "open", label: "Open (Unpaid)", count: invoices.filter((i) => i.status === "open").length },
            { id: "partial", label: "Partially Paid", count: invoices.filter((i) => i.status === "partial").length, color: "text-amber-700" },
            { id: "disputed", label: "Disputed", count: invoices.filter((i) => i.status === "disputed").length, color: "text-purple-700" },
            { id: "paid", label: "Paid", count: invoices.filter((i) => i.status === "paid").length, color: "text-emerald-700" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={cn(
                "px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors",
                statusFilter === tab.id
                  ? "bg-[#002E6E] text-white font-semibold"
                  : "text-slate-600 hover:bg-slate-100"
              )}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>
      </div>

      {/* 4. Invoices Table & Cards */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {filteredInvoices.length === 0 ? (
          <div className="py-12 text-center">
            <Receipt className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-800">No matching invoices found</p>
            <p className="text-xs text-slate-500 mt-0.5">Try clearing your search query or changing filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Customer & GSTIN</th>
                  <th className="py-3 px-3">Invoice # & Dates</th>
                  <th className="py-3 px-3">Total / Paid</th>
                  <th className="py-3 px-3">Balance Due</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Next Action</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => openInvoiceDetail(inv)}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                        {inv.customer_name}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                        {inv.customer_gstin && <span className="font-mono text-slate-600">{inv.customer_gstin}</span>}
                        {inv.customer_phone && <span>• {inv.customer_phone}</span>}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className="font-mono font-medium text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">
                        {inv.invoice_number}
                      </span>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Due: <span className="font-medium text-slate-700">{inv.due_date}</span>
                      </p>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <p className="font-medium text-slate-800">{formatRupee(inv.total)}</p>
                      <p className="text-[11px] text-emerald-600 font-medium">
                        Paid: {formatRupee(inv.amount_paid)}
                      </p>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <p className="text-sm font-bold text-slate-900">{formatRupee(inv.remaining)}</p>
                      {inv.payment_terms && (
                        <span className="text-[10px] text-slate-400 font-medium">{inv.payment_terms}</span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {inv.status === "overdue" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                          <AlertCircle className="w-3 h-3" />
                          {inv.days_overdue}d Overdue
                        </span>
                      )}
                      {inv.status === "partial" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                          <Clock className="w-3 h-3" />
                          Partially Paid
                        </span>
                      )}
                      {inv.status === "open" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">
                          Open
                        </span>
                      )}
                      {inv.status === "disputed" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800">
                          <AlertTriangle className="w-3 h-3" />
                          Disputed
                        </span>
                      )}
                      {inv.status === "paid" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3 h-3" />
                          Paid in Full
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 max-w-[200px]">
                      {inv.promised_payment?.promised_date ? (
                        <p className="text-[11px] text-blue-700 font-medium line-clamp-1">
                          📅 Promised on {inv.promised_payment.promised_date}
                        </p>
                      ) : inv.status === "disputed" ? (
                        <p className="text-[11px] text-amber-700 italic line-clamp-1">
                          Review dispute claim
                        </p>
                      ) : inv.status === "overdue" ? (
                        <p className="text-[11px] text-rose-700 font-medium">
                          Send WhatsApp Follow-up
                        </p>
                      ) : inv.status === "paid" ? (
                        <p className="text-[11px] text-emerald-700 font-medium">Complete</p>
                      ) : (
                        <p className="text-[11px] text-slate-500">Due in {inv.due_date}</p>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {inv.status !== "paid" && (
                          <button
                            onClick={() => openReminderForInvoice(inv)}
                            className="p-1.5 rounded-lg border border-slate-200 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300 transition-colors"
                            title="Draft WhatsApp Reminder"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                        )}
                        {inv.status !== "paid" && (
                          <button
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setPayAmount(inv.remaining.toString());
                              setShowRecordPayment(true);
                            }}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition-colors"
                          >
                            Pay
                          </button>
                        )}
                        <button
                          onClick={() => openInvoiceDetail(inv)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* DRAWER: Invoice Detail Drawer */}
      <AnimatePresence>
        {drawerOpen && selectedInvoice && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-sm">
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drawer Header */}
              <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-bold text-slate-900">
                      {selectedInvoice.invoice_number}
                    </span>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full text-xs font-bold uppercase",
                        selectedInvoice.status === "paid" && "bg-emerald-100 text-emerald-800",
                        selectedInvoice.status === "overdue" && "bg-rose-100 text-rose-800",
                        selectedInvoice.status === "partial" && "bg-amber-100 text-amber-800",
                        selectedInvoice.status === "open" && "bg-blue-100 text-blue-800",
                        selectedInvoice.status === "disputed" && "bg-purple-100 text-purple-800"
                      )}
                    >
                      {selectedInvoice.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Issued: {selectedInvoice.issue_date} • Due: {selectedInvoice.due_date} ({selectedInvoice.payment_terms})
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg"
                    title="Print Invoice"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDrawerOpen(false)}
                    className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                {/* Financial Summary */}
                <div className="grid grid-cols-3 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-[11px] text-slate-500 font-medium">Invoice Total</span>
                    <p className="text-base font-bold text-slate-900 mt-0.5">{formatRupee(selectedInvoice.total)}</p>
                  </div>
                  <div className="border-l border-slate-200 pl-3">
                    <span className="text-[11px] text-slate-500 font-medium">Amount Paid</span>
                    <p className="text-base font-bold text-emerald-700 mt-0.5">{formatRupee(selectedInvoice.amount_paid)}</p>
                  </div>
                  <div className="border-l border-slate-200 pl-3">
                    <span className="text-[11px] text-slate-500 font-medium">Balance Due</span>
                    <p className="text-base font-bold text-rose-700 mt-0.5">{formatRupee(selectedInvoice.remaining)}</p>
                  </div>
                </div>

                {/* Customer Details */}
                <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                  <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    Customer / Buyer Information
                  </h3>
                  <p className="text-sm font-semibold text-slate-900">{selectedInvoice.customer_name}</p>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600">
                    {selectedInvoice.customer_gstin && (
                      <p>GSTIN: <span className="font-mono font-medium text-slate-900">{selectedInvoice.customer_gstin}</span></p>
                    )}
                    {selectedInvoice.customer_phone && (
                      <p>Phone: <span className="text-slate-900">{selectedInvoice.customer_phone}</span></p>
                    )}
                    {selectedInvoice.customer_email && (
                      <p>Email: <span className="text-slate-900">{selectedInvoice.customer_email}</span></p>
                    )}
                  </div>
                </div>

                {/* Line Items */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 font-semibold text-slate-700 text-xs border-b border-slate-200">
                    Line Items
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500 text-[10px] uppercase">
                        <th className="py-2 px-4">Item</th>
                        <th className="py-2 px-2 text-center">Qty</th>
                        <th className="py-2 px-2 text-right">Rate</th>
                        <th className="py-2 px-2 text-right">GST</th>
                        <th className="py-2 px-4 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(selectedInvoice.items_parsed || []).map((item, i) => (
                        <tr key={i}>
                          <td className="py-2 px-4 font-medium text-slate-800">{item.name}</td>
                          <td className="py-2 px-2 text-center">{item.qty}</td>
                          <td className="py-2 px-2 text-right">₹{item.rate.toLocaleString("en-IN")}</td>
                          <td className="py-2 px-2 text-right">{item.gst_rate}%</td>
                          <td className="py-2 px-4 text-right font-semibold">₹{(item.total_with_gst || item.item_total).toLocaleString("en-IN")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="bg-slate-50/70 p-3 text-right space-y-1 text-xs border-t border-slate-100">
                    <p className="text-slate-500">Subtotal: <span className="font-semibold text-slate-800">{formatRupee(selectedInvoice.subtotal)}</span></p>
                    <p className="text-slate-500">GST: <span className="font-semibold text-slate-800">{formatRupee(selectedInvoice.gst_total)}</span></p>
                    <p className="text-xs font-bold text-slate-900">Grand Total: <span className="text-blue-700">{formatRupee(selectedInvoice.total)}</span></p>
                  </div>
                </div>

                {/* Supporting Document / Attachment */}
                {selectedInvoice.attachment_name && (
                  <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="flex items-center gap-2">
                      <Paperclip className="w-4 h-4 text-slate-500" />
                      <span className="font-medium text-slate-800">{selectedInvoice.attachment_name}</span>
                    </div>
                    <span className="text-[10px] text-blue-700 font-semibold hover:underline cursor-pointer">
                      View Document
                    </span>
                  </div>
                )}

                {/* Action Buttons Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                  <button
                    onClick={() => {
                      setPayAmount(selectedInvoice.remaining.toString());
                      setShowRecordPayment(true);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-emerald-700 text-white rounded-xl font-semibold hover:bg-emerald-800"
                  >
                    <CreditCard className="w-4 h-4" />
                    Record Paid
                  </button>
                  <button
                    onClick={() => openReminderForInvoice(selectedInvoice)}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-blue-700 text-white rounded-xl font-semibold hover:bg-blue-800"
                  >
                    <MessageCircle className="w-4 h-4" />
                    WhatsApp
                  </button>
                  <button
                    onClick={() => {
                      setPromiseAmount(selectedInvoice.remaining.toString());
                      setShowPromiseModal(true);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white border border-slate-300 text-slate-700 rounded-xl font-semibold hover:bg-slate-50"
                  >
                    <Calendar className="w-4 h-4" />
                    Promise to Pay
                  </button>
                  <button
                    onClick={() => {
                      setDisputeReason(selectedInvoice.dispute_reason || "");
                      setShowDisputeModal(true);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white border border-slate-300 text-slate-700 rounded-xl font-semibold hover:bg-slate-50"
                  >
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    {selectedInvoice.status === "disputed" ? "Dispute Info" : "Dispute"}
                  </button>
                </div>

                {/* Follow-up Timeline & History */}
                <div className="border border-slate-200 rounded-xl p-4">
                  <h3 className="font-bold text-slate-900 text-xs mb-3 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-slate-600" />
                    Follow-Up Timeline & Commitments
                  </h3>
                  <div className="space-y-3 relative before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                    {(selectedInvoice.timeline || []).map((ev) => (
                      <div key={ev.id} className="relative pl-6">
                        <div className="absolute left-1 top-1 w-2.5 h-2.5 rounded-full bg-blue-600 -translate-x-1" />
                        <p className="font-semibold text-slate-900">{ev.title}</p>
                        <p className="text-[11px] text-slate-600 mt-0.5">{ev.description}</p>
                        <p className="text-[10px] text-slate-400 mt-1">
                          {new Date(ev.created_at).toLocaleString("en-IN")} • By {ev.created_by || "owner"}
                        </p>
                      </div>
                    ))}
                    {(!selectedInvoice.timeline || selectedInvoice.timeline.length === 0) && (
                      <p className="text-slate-400 text-xs">No follow-ups recorded yet.</p>
                    )}
                  </div>
                </div>

                {/* Payment History Ledger */}
                <div className="border border-slate-200 rounded-xl p-4">
                  <h3 className="font-bold text-slate-900 text-xs mb-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Payment History
                  </h3>
                  <div className="divide-y divide-slate-100">
                    {(selectedInvoice.payments || []).map((pmt) => (
                      <div key={pmt.id} className="py-2 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-slate-900">{formatRupee(pmt.amount)}</p>
                          <p className="text-[11px] text-slate-500 uppercase">
                            {pmt.payment_mode} {pmt.reference_number ? `• UTR: ${pmt.reference_number}` : ""}
                          </p>
                        </div>
                        <span className="text-slate-500 text-[11px]">{pmt.payment_date}</span>
                      </div>
                    ))}
                    {(!selectedInvoice.payments || selectedInvoice.payments.length === 0) && (
                      <p className="text-slate-400 text-xs py-2">No payments received yet.</p>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: Record Payment */}
      <AnimatePresence>
        {showRecordPayment && selectedInvoice && (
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
                  <h3 className="text-lg font-bold text-slate-900">Record Payment</h3>
                  <p className="text-xs text-slate-500">
                    {selectedInvoice.invoice_number} • {selectedInvoice.customer_name}
                  </p>
                </div>
                <button onClick={() => setShowRecordPayment(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={submitRecordPayment} className="space-y-3.5 mt-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Amount (₹) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base font-bold text-slate-900"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Remaining Balance: {formatRupee(selectedInvoice.remaining)}</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Payment Date</label>
                    <input
                      type="date"
                      required
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mode</label>
                    <select
                      value={payMode}
                      onChange={(e) => setPayMode(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs bg-white"
                    >
                      <option value="bank_transfer">Bank Transfer (NEFT/RTGS)</option>
                      <option value="upi">UPI (Paytm / GPay)</option>
                      <option value="cheque">Bank Cheque</option>
                      <option value="cash">Cash</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">UTR / Ref #</label>
                  <input
                    type="text"
                    placeholder="e.g. AXISN09823411"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                  <input
                    type="text"
                    placeholder="e.g. Cleared via NetBanking"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowRecordPayment(false)}
                    className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPayment}
                    className="px-5 py-2 bg-emerald-700 text-white font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {submittingPayment ? "Saving..." : "Confirm Payment"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: Draft WhatsApp Reminder */}
      <AnimatePresence>
        {showReminderDraft && selectedInvoice && (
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
                    Review Payment Reminder
                  </h3>
                  <p className="text-xs text-slate-500">
                    Owner review required. No automated messages without approval.
                  </p>
                </div>
                <button onClick={() => setShowReminderDraft(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3.5 mt-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Recipient Phone Number</label>
                  <input
                    type="text"
                    value={draftPhone}
                    onChange={(e) => setDraftPhone(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Message Preview (Editable)</label>
                  <textarea
                    rows={6}
                    value={draftMessage}
                    onChange={(e) => setDraftMessage(e.target.value)}
                    className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 leading-relaxed font-sans focus:bg-white"
                  />
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(draftMessage);
                      toast.success("Copied message to clipboard!");
                    }}
                    className="text-xs text-slate-600 hover:text-slate-900 font-semibold"
                  >
                    Copy Text
                  </button>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowReminderDraft(false)}
                      className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={sendingReminder}
                      onClick={submitSendReminder}
                      className="flex items-center gap-1.5 px-5 py-2 bg-emerald-700 text-white font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sendingReminder ? "Sending..." : "Approve & Send Reminder"}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: Record Promise to Pay */}
      <AnimatePresence>
        {showPromiseModal && selectedInvoice && (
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
                  <h3 className="text-lg font-bold text-slate-900">Record Promise to Pay</h3>
                  <p className="text-xs text-slate-500">Log customer's promised payment date</p>
                </div>
                <button onClick={() => setShowPromiseModal(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={submitPromise} className="space-y-3.5 mt-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Promised Date *</label>
                  <input
                    type="date"
                    required
                    value={promiseDate}
                    onChange={(e) => setPromiseDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Promised Amount (₹)</label>
                  <input
                    type="number"
                    step="any"
                    placeholder="Full balance or part amount"
                    value={promiseAmount}
                    onChange={(e) => setPromiseAmount(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Call / Meeting Notes</label>
                  <textarea
                    rows={3}
                    placeholder="e.g. Spoke with Sharma ji on phone. Confirmed payment next Tuesday after clearing retail batch."
                    value={promiseNotes}
                    onChange={(e) => setPromiseNotes(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowPromiseModal(false)}
                    className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPromise}
                    className="px-5 py-2 bg-blue-700 text-white font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50"
                  >
                    {submittingPromise ? "Saving..." : "Save Commitment"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: Dispute Management */}
      <AnimatePresence>
        {showDisputeModal && selectedInvoice && (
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
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                    Invoice Dispute
                  </h3>
                  <p className="text-xs text-slate-500">Record customer claim or mark resolved</p>
                </div>
                <button onClick={() => setShowDisputeModal(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3.5 mt-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Dispute Reason / Issue</label>
                  <textarea
                    rows={4}
                    placeholder="e.g. Customer flagged 4 damaged pieces in lot B. Debit note or replacement requested."
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  {selectedInvoice.status === "disputed" ? (
                    <button
                      type="button"
                      disabled={submittingDispute}
                      onClick={() => submitDispute(false)}
                      className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg hover:bg-emerald-800"
                    >
                      Resolve Dispute
                    </button>
                  ) : (
                    <div />
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDisputeModal(false)}
                      className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={submittingDispute}
                      onClick={() => submitDispute(true)}
                      className="px-5 py-2 bg-amber-600 text-white font-semibold rounded-lg hover:bg-amber-700 disabled:opacity-50"
                    >
                      {submittingDispute ? "Saving..." : "Mark Disputed"}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: Create B2B Invoice */}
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
                  <p className="text-xs text-slate-500">Record customer invoice and due date terms</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleVoicePrefill}
                    className="flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 text-[11px] font-semibold rounded-lg border border-blue-200 hover:bg-blue-100"
                    title="Simulate Voice Input Prefill"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Voice Prefill
                  </button>
                  <button onClick={() => setShowAddInvoice(false)} className="text-slate-400 hover:text-slate-600">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {isVoicePrefill && (
                <div className="mt-3 p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-blue-800 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Voice extraction applied. Please review fields and items before confirming.</span>
                </div>
              )}

              <form onSubmit={submitCreateInvoice} className="space-y-4 mt-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Customer / Company Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Varanasi Silk Emporium"
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                    <input
                      type="text"
                      placeholder="+91 98765 43210"
                      value={newCustomerPhone}
                      onChange={(e) => setNewCustomerPhone(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Customer GSTIN</label>
                    <input
                      type="text"
                      placeholder="09AABCV8811D1Z5"
                      value={newCustomerGstin}
                      onChange={(e) => setNewCustomerGstin(e.target.value.toUpperCase())}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Payment Due Date *</label>
                    <input
                      type="date"
                      required
                      value={newDueDate}
                      onChange={(e) => setNewDueDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-slate-700">Line Items</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewItems([...newItems, { name: "", qty: 1, rate: 0, gst_rate: 5 }])
                      }
                      className="text-blue-700 hover:underline font-semibold"
                    >
                      + Add Item
                    </button>
                  </div>
                  <div className="space-y-2">
                    {newItems.map((item, idx) => (
                      <div key={idx} className="flex gap-2 items-center">
                        <input
                          type="text"
                          placeholder="Item name"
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
                        <span className="text-[11px] text-slate-500 font-mono w-12 text-right">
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
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notes / Terms</label>
                  <textarea
                    rows={2}
                    placeholder="Payment terms, bank account details, or delivery notes"
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddInvoice(false)}
                    className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingInvoice}
                    className="px-5 py-2 bg-[#002E6E] text-white font-semibold rounded-lg hover:bg-[#002555] disabled:opacity-50"
                  >
                    {submittingInvoice ? "Saving..." : "Create Invoice"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
