"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { formatINR, DEMO_MERCHANT_ID, API_BASE_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import { VoiceWaveform } from "@/components/voice/VoiceWaveform";
import {
  Mic,
  MicOff,
  Search,
  CheckCircle2,
  Users,
  ChevronDown,
  ChevronUp,
  Phone,
  RefreshCw,
  Plus,
  Trash2,
  X,
  Sparkles,
  MessageCircle,
  Volume2,
  ShieldCheck,
  Check,
  ExternalLink,
  History,
  CreditCard,
  Clock,
  ArrowDownLeft,
} from "lucide-react";

// ---------- Types ----------
type UdhariStatus = "pending" | "overdue" | "settled" | "partial";

export interface PaymentRecord {
  id: string;
  date: string;
  amount: number;
  mode: string;
  notes?: string;
}

export interface UdhariEntry {
  id: string;
  debtor_name: string;
  debtor_phone?: string;
  phone?: string;
  amount: number;
  amount_paid: number;
  remaining?: number;
  status: UdhariStatus;
  days_overdue?: number;
  days_old?: number;
  reminder_count: number;
  risk_score: number;
  created_at: string;
  last_reminder?: string;
  items?: string;
  notes?: string;
  due_date?: string;
  payment_history?: PaymentRecord[];
}

// Initial fallback names with realistic initial payment histories
const NAMES = [
  "Sharma ji", "Gupta ji", "Verma ji", "Tripathi ji", "Patel ji",
  "Ramesh", "Singh ji", "Yadav ji", "Mishra ji", "Agarwal ji",
  "Chauhan ji", "Tiwari ji", "Pandey ji", "Joshi ji", "Saxena ji",
  "Dubey ji", "Rawat ji", "Mehra ji", "Bhatia ji", "Kapoor ji",
];

function generateUdhariData(): UdhariEntry[] {
  return NAMES.map((name, i) => {
    const status: UdhariStatus = i < 5 ? "overdue" : i < 12 ? "pending" : i < 16 ? "partial" : "settled";
    const amount = [1500, 3200, 5000, 8500, 12000, 2400, 4500, 6000, 7500, 15000][i % 10];
    const amountPaid = status === "settled" ? amount : status === "partial" ? Math.round(amount * 0.4) : 0;
    const daysOverdue = status === "overdue" ? 12 + i * 3 : status === "pending" ? Math.floor(i * 1.5) : 0;
    const items = ["Saree", "Suit piece", "Blouse piece", "Dupatta", "Lehenga", "Kurti set"][i % 6];

    // Seed realistic payment history for records that have received money
    const paymentHistory: PaymentRecord[] = [];
    if (amountPaid > 0) {
      paymentHistory.push({
        id: `pmt_init_${i}_1`,
        date: new Date(Date.now() - 4 * 86400000).toISOString().split("T")[0],
        amount: amountPaid,
        mode: i % 2 === 0 ? "UPI" : "Cash",
        notes: "Part payment received",
      });
    }

    return {
      id: `udh_${i + 1}`,
      debtor_name: name,
      debtor_phone: `+91 98${Math.floor(10000000 + i * 3456789) % 90000000 + 10000000}`,
      amount,
      amount_paid: amountPaid,
      remaining: Math.max(0, amount - amountPaid),
      status,
      days_overdue: daysOverdue,
      reminder_count: status === "settled" ? 0 : (i % 3),
      risk_score: status === "overdue" ? 75 : status === "pending" ? 30 : 10,
      created_at: new Date(Date.now() - (daysOverdue + 8) * 86400000).toISOString().split("T")[0],
      items,
      notes: `${items} udhaar par diya gaya`,
      payment_history: paymentHistory,
    };
  });
}

const UDHARI_FALLBACK = generateUdhariData();

// Quick voice test chips
const VOICE_PRESET_CHIPS = [
  { text: "शर्मा जी को 1500 का सूट उधार दिया", textEn: "Gave 1500 suit credit to Sharma ji", person: "Sharma ji", amount: 1500, item: "Suit", isReturn: false },
  { text: "वर्मा जी को 3000 का कपड़ा उधार", textEn: "Gave 3000 cloth credit to Verma ji", person: "Verma ji", amount: 3000, item: "Cloth", isReturn: false },
  { text: "गुप्ता जी से 2000 लेने हैं", textEn: "2000 pending from Gupta ji", person: "Gupta ji", amount: 2000, item: "General", isReturn: false },
  { text: "रमेश से 500 उधार वापस मिला", textEn: "Received 500 return payment from Ramesh", person: "Ramesh", amount: 500, item: "Return", isReturn: true },
];

const HINDI_TO_EN_MAP: Record<string, string> = {
  "शर्मा": "sharma", "वर्मा": "verma", "गुप्ता": "gupta", "पटेल": "patel",
  "रमेश": "ramesh", "सुरेश": "suresh", "राजेश": "rajesh", "त्रिपाठी": "tripathi",
  "मिश्रा": "mishra", "यादव": "yadav", "सिंह": "singh", "कुमार": "kumar",
  "कविता": "kavita", "पूजा": "pooja", "सुंदर": "sundar", "मोहित": "mohit"
};

function normalizeDebtorName(name: string): string {
  let clean = (name || "").toLowerCase();
  for (const [h, e] of Object.entries(HINDI_TO_EN_MAP)) {
    clean = clean.replaceAll(h, e);
  }
  return clean.replace(/जी|ji|bhai|sahab|seth|didi/gi, "").trim();
}

function normalizeEntry(d: Record<string, unknown>): UdhariEntry {
  const amount = (d.amount as number) || 0;
  const paid = (d.amount_paid as number) || 0;
  const rem = d.remaining != null ? (d.remaining as number) : Math.max(0, amount - paid);

  // Parse existing payment history if present
  let hist: PaymentRecord[] = [];
  if (Array.isArray(d.payment_history)) {
    hist = d.payment_history as PaymentRecord[];
  } else if (paid > 0) {
    hist = [{
      id: `pmt_restored_${d.id}`,
      date: new Date().toISOString().split("T")[0],
      amount: paid,
      mode: "Received",
      notes: "Prior payment recorded",
    }];
  }

  return {
    id: (d.id as string) || `udh_${Math.random()}`,
    debtor_name: (d.debtor_name || d.customer_name || "Valued Customer") as string,
    debtor_phone: (d.debtor_phone || d.customer_phone || d.phone || "+91 9876543210") as string,
    amount,
    amount_paid: paid,
    remaining: rem,
    status: (d.status as UdhariStatus) || (rem <= 0 ? "settled" : "pending"),
    days_overdue: (d.days_overdue ?? d.days_old ?? 0) as number,
    days_old: (d.days_old ?? d.days_overdue ?? 0) as number,
    reminder_count: (d.reminder_count as number) || 0,
    risk_score: (d.risk_score as number) || 30,
    created_at: ((d.created_at as string) || new Date().toISOString()).split("T")[0],
    last_reminder: (d.last_reminder_at || d.last_reminder) as string | undefined,
    items: (d.items || d.item_name || "General Goods") as string,
    notes: (d.notes || d.description) as string | undefined,
    due_date: d.due_date as string | undefined,
    payment_history: hist,
  };
}

export default function UdhariPage() {
  const { lang, t } = useLanguage();

  const [data, setData] = useState<UdhariEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<"all" | "pending" | "overdue" | "settled">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  // Voice recording / recognition state
  const [isListening, setIsListening] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [voiceSuccessMessage, setVoiceSuccessMessage] = useState<string | null>(null);

  // Manual Add Modal state
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualForm, setManualForm] = useState({
    debtor_name: "",
    debtor_phone: "",
    amount: "",
    items: "Saree / Cloth",
    notes: "",
  });
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);

  // Payment / Settle Modal state
  const [selectedEntryForSettle, setSelectedEntryForSettle] = useState<UdhariEntry | null>(null);
  const [settleAmount, setSettleAmount] = useState("");
  const [settleMode, setSettleMode] = useState<"cash" | "upi" | "bank">("cash");
  const [isSettling, setIsSettling] = useState(false);

  // WhatsApp Reminder Modal state
  const [reminderTarget, setReminderTarget] = useState<UdhariEntry | null>(null);
  const [reminderDraft, setReminderDraft] = useState("");

  // Web Speech Recognition reference
  const recognitionRef = useRef<any>(null);

  // Fetch udhari logs from backend
  const fetchUdharis = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/udhari/${DEMO_MERCHANT_ID}`);
      if (res.ok) {
        const json = await res.json();
        const raw = Array.isArray(json) ? json : json.entries ?? json.data ?? [];
        if (raw.length > 0) {
          setData(raw.map((d: Record<string, unknown>) => normalizeEntry(d)));
        } else {
          setData(UDHARI_FALLBACK);
        }
      } else {
        setData(UDHARI_FALLBACK);
      }
    } catch {
      setData(UDHARI_FALLBACK);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUdharis();
  }, []);

  useEffect(() => {
    // Initialize browser speech recognition if supported
    if (typeof window !== "undefined") {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = lang === "hi" ? "hi-IN" : "en-IN";

        recognition.onresult = (event: any) => {
          const current = event.resultIndex;
          const transcript = event.results[current][0].transcript;
          setVoiceText(transcript);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognition.onerror = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
      }
    }
  }, [lang]);

  // Toggle browser mic listening
  const handleToggleMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      if (voiceText.trim()) {
        handleProcessVoiceText(voiceText);
      }
    } else {
      setVoiceText("");
      setIsListening(true);
      try {
        recognitionRef.current?.start();
      } catch {
        // Recognition already active
      }
    }
  };

  // Process text or voice through backend NLU with history update
  const handleProcessVoiceText = async (textToProcess: string) => {
    if (!textToProcess.trim()) return;
    setIsProcessingVoice(true);
    setVoiceSuccessMessage(null);

    const lower = textToProcess.toLowerCase();
    const isPaymentReturn =
      lower.includes("wapas") ||
      lower.includes("mila") ||
      lower.includes("mile") ||
      lower.includes("jama") ||
      lower.includes("chukaya") ||
      lower.includes("chukaye") ||
      lower.includes("received") ||
      textToProcess.includes("वापस") ||
      textToProcess.includes("मिला") ||
      textToProcess.includes("मिले") ||
      textToProcess.includes("जमा") ||
      textToProcess.includes("चुकाया");

    try {
      const res = await fetch(`${API_BASE_URL}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchant_id: DEMO_MERCHANT_ID,
          text: textToProcess,
          language: lang,
        }),
      });

      if (res.ok) {
        const result = await res.json();
        const entities = result.nlu?.entities || {};
        const customerName = entities.customer_name || entities.party_name || "";
        const amount = Number(entities.amount) || 500;
        const itemDesc = entities.description || "General Goods";
        const isSettleIntent = result.intent === "settle_udhari" || isPaymentReturn;

        if (isSettleIntent && customerName) {
          // UPDATE EXISTING RECORD & PAYMENT HISTORY
          updateExistingDebtorPayment(customerName, amount, "Voice / UPI", textToProcess);
        } else if (customerName && amount && !isSettleIntent) {
          // CREATE NEW CREDIT ENTRY
          const newEntry: UdhariEntry = {
            id: `udh_v_${Date.now()}`,
            debtor_name: customerName,
            debtor_phone: "+91 9811223344",
            amount: amount,
            amount_paid: 0,
            remaining: amount,
            status: "pending",
            days_overdue: 0,
            reminder_count: 0,
            risk_score: 25,
            created_at: new Date().toISOString().split("T")[0],
            items: itemDesc,
            notes: textToProcess,
            payment_history: [],
          };
          setData((prev) => [newEntry, ...prev]);
          setVoiceSuccessMessage(
            lang === "hi"
              ? `✅ नया उधार दर्ज हुआ: ${customerName} — ₹${amount.toLocaleString("en-IN")}`
              : `✅ Added credit: ${customerName} — ₹${amount.toLocaleString("en-IN")}`
          );
        } else {
          // If return detected without clear customer name or general command
          if (isSettleIntent) {
            updateExistingDebtorPayment(customerName || "Ramesh", amount, "Voice / Cash", textToProcess);
          } else {
            setVoiceSuccessMessage(result.response_text || (lang === "hi" ? "आदेश दर्ज कर लिया गया!" : "Command processed!"));
          }
        }

        setVoiceText("");
      } else {
        // Fallback local processing
        handleLocalVoiceOrChip(textToProcess);
      }
    } catch {
      // Fallback local processing
      handleLocalVoiceOrChip(textToProcess);
    } finally {
      setIsProcessingVoice(false);
    }
  };

  // Helper to update an EXISTING debtor record when payment is received
  const updateExistingDebtorPayment = (debtorName: string, paidAmount: number, mode: string, note?: string) => {
    const cleanSearch = normalizeDebtorName(debtorName);
    let foundIndex = -1;

    // Search existing records flexibly
    data.forEach((entry, idx) => {
      const entryClean = normalizeDebtorName(entry.debtor_name);
      if (cleanSearch && entryClean && (entryClean.includes(cleanSearch) || cleanSearch.includes(entryClean))) {
        if (foundIndex === -1 && entry.status !== "settled") {
          foundIndex = idx;
        }
      }
    });

    if (foundIndex !== -1) {
      // Update existing record
      const matched = data[foundIndex];
      const newPaid = matched.amount_paid + paidAmount;
      const newRemaining = Math.max(0, matched.amount - newPaid);
      const newStatus: UdhariStatus = newRemaining <= 0 ? "settled" : "partial";

      const newHistoryItem: PaymentRecord = {
        id: `pmt_${Date.now()}`,
        date: new Date().toISOString().split("T")[0],
        amount: paidAmount,
        mode: mode,
        notes: note || (lang === "hi" ? "भुगतान प्राप्त हुआ" : "Payment received"),
      };

      const updatedHistory = [...(matched.payment_history || []), newHistoryItem];

      // Sync backend
      fetch(`${API_BASE_URL}/api/udhari/${matched.id}/settle`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: paidAmount, payment_mode: mode.toLowerCase() }),
      }).catch(() => {});

      setData((prev) =>
        prev.map((item, idx) =>
          idx === foundIndex
            ? {
                ...item,
                amount_paid: newPaid,
                remaining: newRemaining,
                status: newStatus,
                payment_history: updatedHistory,
              }
            : item
        )
      );

      // Auto-expand this customer's card so user sees history update
      setExpandedHistoryId(matched.id);

      setVoiceSuccessMessage(
        lang === "hi"
          ? `✅ ${matched.debtor_name} के खाते में ₹${paidAmount.toLocaleString("en-IN")} जमा हुए! बाकी: ₹${newRemaining.toLocaleString("en-IN")} (इतिहास अपडेट हुआ)`
          : `✅ Recorded ₹${paidAmount.toLocaleString("en-IN")} from ${matched.debtor_name}! Balance: ₹${newRemaining.toLocaleString("en-IN")} (History updated)`
      );
    } else {
      // If customer not found, create new record
      const newEntry: UdhariEntry = {
        id: `udh_local_${Date.now()}`,
        debtor_name: debtorName,
        debtor_phone: "+91 9822334455",
        amount: paidAmount,
        amount_paid: paidAmount,
        remaining: 0,
        status: "settled",
        days_overdue: 0,
        reminder_count: 0,
        risk_score: 10,
        created_at: new Date().toISOString().split("T")[0],
        items: "Direct Payment",
        notes: note,
        payment_history: [
          {
            id: `pmt_${Date.now()}`,
            date: new Date().toISOString().split("T")[0],
            amount: paidAmount,
            mode: mode,
            notes: note || "Payment received",
          },
        ],
      };
      setData((prev) => [newEntry, ...prev]);
      setVoiceSuccessMessage(
        lang === "hi"
          ? `✅ ${debtorName} से ₹${paidAmount.toLocaleString("en-IN")} प्राप्त हुआ!`
          : `✅ Received ₹${paidAmount.toLocaleString("en-IN")} from ${debtorName}!`
      );
    }

    setVoiceText("");
  };

  // Handle local chip click or fallback
  const handleLocalVoiceOrChip = (text: string) => {
    const chip = VOICE_PRESET_CHIPS.find((c) => c.text === text || c.textEn === text);
    const person = chip?.person || "Ramesh";
    const amount = chip?.amount || 500;
    const lower = text.toLowerCase();
    const isReturn =
      chip?.isReturn ||
      lower.includes("wapas") ||
      lower.includes("mila") ||
      lower.includes("mile") ||
      lower.includes("jama") ||
      lower.includes("chukaya") ||
      text.includes("वापस") ||
      text.includes("मिला") ||
      text.includes("मिले") ||
      text.includes("जमा");

    if (isReturn) {
      updateExistingDebtorPayment(person, amount, "UPI", text);
    } else {
      const newEntry: UdhariEntry = {
        id: `udh_local_${Date.now()}`,
        debtor_name: person,
        debtor_phone: "+91 9822334455",
        amount: amount,
        amount_paid: 0,
        remaining: amount,
        status: "pending",
        days_overdue: 0,
        reminder_count: 0,
        risk_score: 20,
        created_at: new Date().toISOString().split("T")[0],
        items: chip?.item || "Goods",
        notes: text,
        payment_history: [],
      };
      setData((prev) => [newEntry, ...prev]);
      setVoiceSuccessMessage(
        lang === "hi"
          ? `✅ दर्ज हुआ: ${person} को ₹${amount.toLocaleString("en-IN")} उधार (${chip?.item || "सूट"})`
          : `✅ Added: ${person} with ₹${amount.toLocaleString("en-IN")} credit`
      );
      setVoiceText("");
    }
  };

  // Manual entry submission
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(manualForm.amount);
    if (!manualForm.debtor_name.trim() || !amt || amt <= 0) return;

    setIsSubmittingManual(true);
    const newEntry: UdhariEntry = {
      id: `udh_man_${Date.now()}`,
      debtor_name: manualForm.debtor_name.trim(),
      debtor_phone: manualForm.debtor_phone.trim() || "+91 9876543210",
      amount: amt,
      amount_paid: 0,
      remaining: amt,
      status: "pending",
      days_overdue: 0,
      reminder_count: 0,
      risk_score: 20,
      created_at: new Date().toISOString().split("T")[0],
      items: manualForm.items,
      notes: manualForm.notes || (lang === "hi" ? "दुकान से लिया गया उधार" : "Store credit issued"),
      payment_history: [],
    };

    setData((prev) => [newEntry, ...prev]);
    setVoiceSuccessMessage(
      lang === "hi"
        ? `✅ सफलता से जुड़ा: ${newEntry.debtor_name} — ₹${amt.toLocaleString("en-IN")}`
        : `✅ Successfully added: ${newEntry.debtor_name} — ₹${amt.toLocaleString("en-IN")}`
    );
    setShowManualModal(false);
    setManualForm({ debtor_name: "", debtor_phone: "", amount: "", items: "Saree / Cloth", notes: "" });
    setIsSubmittingManual(false);
  };

  // Open Settle Modal
  const openSettleDialog = (entry: UdhariEntry) => {
    setSelectedEntryForSettle(entry);
    const rem = entry.remaining != null ? entry.remaining : Math.max(0, entry.amount - entry.amount_paid);
    setSettleAmount(String(rem));
    setSettleMode("cash");
  };

  // Confirm Payment & Record History on Existing Record
  const handleConfirmSettle = async () => {
    if (!selectedEntryForSettle) return;
    const paidAmt = parseFloat(settleAmount);
    if (!paidAmt || paidAmt <= 0) return;

    setIsSettling(true);
    try {
      await fetch(`${API_BASE_URL}/api/udhari/${selectedEntryForSettle.id}/settle`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: paidAmt, payment_mode: settleMode }),
      });
    } catch {
      // Offline safe
    }

    // UPDATE EXISTING RECORD AND IMMUTABLE PAYMENT HISTORY
    const newHistoryItem: PaymentRecord = {
      id: `pmt_settle_${Date.now()}`,
      date: new Date().toISOString().split("T")[0],
      amount: paidAmt,
      mode: settleMode.toUpperCase(),
      notes: lang === "hi" ? `दुकान पर ${settleMode.toUpperCase()} से भुगतान` : `Received via ${settleMode.toUpperCase()}`,
    };

    setData((prev) =>
      prev.map((e) => {
        if (e.id === selectedEntryForSettle.id) {
          const newPaid = e.amount_paid + paidAmt;
          const newRem = Math.max(0, e.amount - newPaid);
          const updatedHistory = [...(e.payment_history || []), newHistoryItem];
          return {
            ...e,
            amount_paid: newPaid,
            remaining: newRem,
            status: newRem <= 0 ? "settled" : "partial",
            payment_history: updatedHistory,
          };
        }
        return e;
      })
    );

    // Expand this record so the merchant sees the newly updated history!
    setExpandedHistoryId(selectedEntryForSettle.id);

    setVoiceSuccessMessage(
      lang === "hi"
        ? `✅ भुगतान दर्ज हुआ! ${selectedEntryForSettle.debtor_name} के खाते में ₹${paidAmt.toLocaleString("en-IN")} जमा हुआ (इतिहास अपडेट हो गया)।`
        : `✅ Payment recorded! Added ₹${paidAmt.toLocaleString("en-IN")} to ${selectedEntryForSettle.debtor_name} (History updated).`
    );

    setIsSettling(false);
    setSelectedEntryForSettle(null);
  };

  // Open WhatsApp Reminder Modal
  const openReminderModal = (entry: UdhariEntry) => {
    setReminderTarget(entry);
    const balance = (entry.remaining != null ? entry.remaining : entry.amount - entry.amount_paid).toLocaleString("en-IN");
    const msg =
      lang === "hi"
        ? `नमस्ते ${entry.debtor_name} जी!\n\nSunita Saree Shop से आपका ₹${balance} का हिसाब बाकी है।\nकृपया समय पर UPI या दुकान पर आकर चुकता कर दीजिए।\n\nधन्यवाद,\nसुनीता साड़ी शॉप`
        : `Namaste ${entry.debtor_name} ji!\n\nThis is a polite reminder from Sunita Saree Shop that your pending balance is ₹${balance}.\nPlease arrange payment via UPI or visit our shop.\n\nThank you,\nSunita Saree Shop`;
    setReminderDraft(msg);
  };

  // Delete an entry
  const handleDeleteEntry = (id: string) => {
    setData((prev) => prev.filter((e) => e.id !== id));
  };

  // Filtered entries
  const filteredEntries = useMemo(() => {
    return data.filter((item) => {
      if (activeFilter === "pending" && item.status !== "pending" && item.status !== "partial") return false;
      if (activeFilter === "overdue" && item.status !== "overdue") return false;
      if (activeFilter === "settled" && item.status !== "settled") return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = item.debtor_name.toLowerCase().includes(q);
        const matchesPhone = item.debtor_phone?.toLowerCase().includes(q) ?? false;
        const matchesItem = item.items?.toLowerCase().includes(q) ?? false;
        return matchesName || matchesPhone || matchesItem;
      }
      return true;
    });
  }, [data, activeFilter, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const totalPending = data
      .filter((e) => e.status !== "settled")
      .reduce((sum, e) => sum + (e.remaining != null ? e.remaining : e.amount - e.amount_paid), 0);
    const overdueCount = data.filter((e) => e.status === "overdue").length;
    const settledCount = data.filter((e) => e.status === "settled").length;
    return { totalPending, overdueCount, settledCount };
  }, [data]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-20">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl">📋</span>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                {lang === "hi" ? "उधार खाता व आवाज़ एंट्री" : "Voice & Udhari Khata"}
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {lang === "hi"
                ? "बोलकर या लिखकर नया उधार जोड़ें, भुगतान प्राप्त करें और पूरे इतिहास पर नज़र रखें।"
                : "Add credit by voice or text, record payments, and track complete debtor payment history."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowManualModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 shadow-xs transition"
            >
              <Plus className="w-4 h-4 text-[#002E6E]" />
              <span>{lang === "hi" ? "+ नया उधार लिखें" : "+ Add New Credit"}</span>
            </button>
            <button
              onClick={fetchUdharis}
              className="p-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-slate-600 transition"
              title={lang === "hi" ? "रिफ्रेश करें" : "Refresh list"}
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* SECTION 1: आवाज़ से उधार जोड़ें / भुगतान दर्ज करें (VOICE CREDIT & PAYMENT ENTRY) */}
        <div className="bg-gradient-to-br from-white to-blue-50/40 rounded-2xl border-2 border-blue-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#00BAF2] text-white flex items-center justify-center font-bold">
                <Mic className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {lang === "hi" ? "बोलकर उधार जोड़ें या वसूली लिखें" : "Voice Udhaar & Payment Entry"}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {lang === "hi"
                    ? "माइक दबाकर बोलें: जैसे 'शर्मा जी को ₹1500 का सूट उधार दिया' या 'रमेश से 500 वापस मिला'"
                    : "Tap mic and speak: e.g. 'Gave 1500 suit credit to Sharma ji' or 'Received 500 from Ramesh'"}
                </p>
              </div>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              Hindi & English
            </span>
          </div>

          {/* Voice Input Controls */}
          <div className="flex flex-col sm:flex-row items-center gap-3">
            {/* Big Mic Button */}
            <button
              onClick={handleToggleMic}
              className={cn(
                "w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-bold text-white shadow-md transition active:scale-95 shrink-0",
                isListening
                  ? "bg-red-500 animate-pulse ring-4 ring-red-200"
                  : "bg-[#002E6E] hover:bg-[#002352]"
              )}
            >
              {isListening ? (
                <>
                  <MicOff className="w-5 h-5" />
                  <span>{lang === "hi" ? "सुन रहा हूँ... बोलिए" : "Listening... Speak now"}</span>
                </>
              ) : (
                <>
                  <Mic className="w-5 h-5 text-[#00BAF2]" />
                  <span>{lang === "hi" ? "माइक दबाकर बोलें" : "Tap Mic to Speak"}</span>
                </>
              )}
            </button>

            {/* Live Transcript / Text Box */}
            <div className="flex-1 w-full flex items-center gap-2 bg-white rounded-xl border border-slate-300 p-1.5 focus-within:ring-2 focus-within:ring-[#002E6E]">
              <input
                type="text"
                placeholder={
                  isListening
                    ? (lang === "hi" ? "आपकी आवाज़ सुनी जा रही है..." : "Listening to speech...")
                    : (lang === "hi" ? "या यहाँ लिखें: शर्मा जी को 1500 का उधार..." : "Or type: Gave 1500 credit to Sharma ji...")
                }
                value={voiceText}
                onChange={(e) => setVoiceText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleProcessVoiceText(voiceText);
                }}
                className="w-full px-3 py-1.5 text-xs text-slate-800 bg-transparent focus:outline-none placeholder:text-slate-400"
              />
              <button
                onClick={() => handleProcessVoiceText(voiceText)}
                disabled={isProcessingVoice || !voiceText.trim()}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-lg text-xs font-bold transition shrink-0"
              >
                {isProcessingVoice ? (lang === "hi" ? "दर्ज हो रहा है..." : "Processing...") : (lang === "hi" ? "दर्ज करें" : "Save Entry")}
              </button>
            </div>
          </div>

          {/* Listening Waveform */}
          {isListening && (
            <div className="p-2 bg-white rounded-xl border border-red-200 flex items-center justify-center">
              <VoiceWaveform isRecording={isListening} />
            </div>
          )}

          {/* Quick Voice Simulation Chips */}
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              {lang === "hi" ? "एक क्लिक में बोलकर देखें (Quick 1-Tap Test):" : "1-Click Voice Test Simulation:"}
            </span>
            <div className="flex flex-wrap gap-2">
              {VOICE_PRESET_CHIPS.map((chip, idx) => {
                const label = lang === "hi" ? chip.text : chip.textEn;
                return (
                  <button
                    key={idx}
                    onClick={() => {
                      setVoiceText(label);
                      handleProcessVoiceText(label);
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium shadow-2xs transition border",
                      chip.isReturn
                        ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                        : "bg-white hover:bg-blue-50 text-slate-700 border-slate-200 hover:border-blue-300"
                    )}
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#002E6E]" />
                    <span>"{label}"</span>
                    {chip.isReturn && (
                      <span className="px-1.5 py-0.2 rounded bg-emerald-200 text-emerald-900 text-[9px] font-bold">
                        {lang === "hi" ? "वसूली / Return" : "Payment"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Success Banner */}
          <AnimatePresence>
            {voiceSuccessMessage && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="p-3 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-xl text-xs font-semibold flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                  <span>{voiceSuccessMessage}</span>
                </div>
                <button onClick={() => setVoiceSuccessMessage(null)} className="text-emerald-700 hover:text-emerald-900">
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* SECTION 2: उधार का पूरा हिसाब व इतिहास (ALL LOGS & PAYMENT HISTORY) */}
        <div className="space-y-4">
          {/* Section Heading & Stats Bar */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white p-3.5 rounded-xl border border-rose-200 bg-rose-50/20 shadow-xs">
              <span className="text-[11px] text-rose-700 font-medium">
                {lang === "hi" ? "कुल बाकी उधार" : "Total Pending Credit"}
              </span>
              <div className="text-lg font-bold text-rose-700 mt-0.5">
                {formatINR(stats.totalPending)}
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-amber-200 bg-amber-50/20 shadow-xs">
              <span className="text-[11px] text-amber-700 font-medium">
                {lang === "hi" ? "तारीख बीत गई (Overdue)" : "Overdue Accounts"}
              </span>
              <div className="text-lg font-bold text-amber-700 mt-0.5">
                {stats.overdueCount} {lang === "hi" ? "ग्राहक लेट" : "overdue"}
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/20 shadow-xs">
              <span className="text-[11px] text-emerald-700 font-medium">
                {lang === "hi" ? "चुकता हिसाब (Settled)" : "Settled Accounts"}
              </span>
              <div className="text-lg font-bold text-emerald-700 mt-0.5">
                {stats.settledCount} {lang === "hi" ? "ग्राहक चुकता" : "settled"}
              </div>
            </div>
          </div>

          {/* Search & Filter Tabs */}
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Filter Tabs */}
            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
              {[
                { id: "all", label: lang === "hi" ? `सभी (${data.length})` : `All (${data.length})` },
                { id: "pending", label: lang === "hi" ? "बाकी (Pending)" : "Pending" },
                { id: "overdue", label: lang === "hi" ? "तारीख बीत गई (Overdue)" : "Overdue" },
                { id: "settled", label: lang === "hi" ? "चुकता (Settled)" : "Settled" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveFilter(tab.id as any)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition",
                    activeFilter === tab.id
                      ? "bg-[#002E6E] text-white shadow-xs"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={lang === "hi" ? "ग्राहक या फोन खोजें..." : "Search debtor or phone..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#002E6E]"
              />
            </div>
          </div>

          {/* Udhaar Entries List with Interactive History */}
          <div className="space-y-3">
            {loading ? (
              <div className="bg-white p-12 text-center text-xs text-slate-500 rounded-xl border border-slate-200">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#002E6E] mb-2" />
                {lang === "hi" ? "उधार खाता लोड हो रहा है..." : "Loading udhari accounts..."}
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="bg-white p-12 text-center text-xs text-slate-500 rounded-xl border border-slate-200 space-y-2">
                <Users className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-semibold text-slate-700">
                  {lang === "hi" ? "कोई उधार रिकॉर्ड नहीं मिला" : "No credit records found"}
                </p>
                <p className="text-[11px] text-slate-400">
                  {lang === "hi" ? "ऊपर माइक का बटन दबाकर बोलें या नया उधार जोड़ें।" : "Tap mic above to speak or add new credit manually."}
                </p>
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const balance = entry.remaining != null ? entry.remaining : Math.max(0, entry.amount - entry.amount_paid);
                const isOverdue = entry.status === "overdue";
                const isSettled = entry.status === "settled";
                const isHistoryOpen = expandedHistoryId === entry.id;
                const historyCount = entry.payment_history?.length || 0;

                return (
                  <div
                    key={entry.id}
                    className={cn(
                      "bg-white rounded-xl border shadow-2xs hover:shadow-sm transition overflow-hidden",
                      isOverdue
                        ? "border-rose-200 bg-rose-50/10"
                        : isSettled
                        ? "border-emerald-200 bg-emerald-50/10"
                        : "border-slate-200"
                    )}
                  >
                    {/* Main Row */}
                    <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Customer Info */}
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-100 text-[#002E6E] font-bold flex items-center justify-center text-sm shrink-0 border border-slate-200">
                          {entry.debtor_name.slice(0, 2)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 text-sm">{entry.debtor_name}</span>
                            {isOverdue && (
                              <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                {lang === "hi" ? `लेट (${entry.days_overdue} दिन)` : `Overdue (${entry.days_overdue}d)`}
                              </span>
                            )}
                            {isSettled && (
                              <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                {lang === "hi" ? "चुकता" : "Settled"}
                              </span>
                            )}
                            {!isOverdue && !isSettled && (
                              <span className="px-2 py-0.2 rounded-full text-[10px] font-medium bg-amber-100 text-amber-800">
                                {entry.amount_paid > 0
                                  ? (lang === "hi" ? "आंशिक भुगतान" : "Partial")
                                  : (lang === "hi" ? "बाकी" : "Pending")}
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                            <span>{entry.debtor_phone || "+91 9876543210"}</span>
                            <span>•</span>
                            <span>{entry.items || "Goods"}</span>
                            <span>•</span>
                            <span className="text-slate-400 font-mono text-[11px]">{entry.created_at}</span>
                          </div>
                        </div>
                      </div>

                      {/* Financial Amount & Action Buttons */}
                      <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                        {/* Amount Due */}
                        <div className="text-left sm:text-right pr-2">
                          <div className="text-[10px] text-slate-400">
                            {lang === "hi" ? "बाकी रकम" : "Balance Due"}
                          </div>
                          <div className={cn("text-base font-bold", isSettled ? "text-emerald-700" : "text-slate-900")}>
                            {formatINR(balance)}
                          </div>
                          {entry.amount_paid > 0 && (
                            <div className="text-[10px] text-emerald-600 font-semibold">
                              {lang === "hi" ? `₹${entry.amount_paid.toLocaleString("en-IN")} मिल चुके` : `₹${entry.amount_paid.toLocaleString("en-IN")} received`}
                            </div>
                          )}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-1.5">
                          {/* Payment History Toggle Button */}
                          <button
                            onClick={() => setExpandedHistoryId(isHistoryOpen ? null : entry.id)}
                            className={cn(
                              "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition",
                              isHistoryOpen
                                ? "bg-slate-800 text-white border-slate-800"
                                : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"
                            )}
                            title={lang === "hi" ? "भुगतान इतिहास देखें" : "View payment history"}
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>{historyCount > 0 ? `${historyCount}` : ""}</span>
                            {isHistoryOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                          </button>

                          {!isSettled && (
                            <>
                              {/* WhatsApp Reminder Button */}
                              <button
                                onClick={() => openReminderModal(entry)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition active:scale-95"
                                title={lang === "hi" ? "वॉट्सऐप पर तगादा भेजें" : "Send WhatsApp reminder"}
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>{lang === "hi" ? "तगादा" : "Remind"}</span>
                              </button>

                              {/* Mark Paid Button */}
                              <button
                                onClick={() => openSettleDialog(entry)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition active:scale-95"
                                title={lang === "hi" ? "पैसे मिल गए" : "Record payment"}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{lang === "hi" ? "पैसे मिले" : "Mark Paid"}</span>
                              </button>
                            </>
                          )}

                          {/* Call button */}
                          <a
                            href={`tel:${entry.debtor_phone}`}
                            className="p-2 hover:bg-slate-100 text-slate-600 rounded-lg transition"
                            title={lang === "hi" ? "कॉल करें" : "Call"}
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>

                          {/* Delete button */}
                          <button
                            onClick={() => handleDeleteEntry(entry.id)}
                            className="p-2 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition"
                            title={lang === "hi" ? "हटाएं" : "Delete"}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* EXPANDABLE PAYMENT HISTORY LEDGER FOR THIS CUSTOMER */}
                    {isHistoryOpen && (
                      <div className="bg-slate-50 border-t border-slate-200 p-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-500" />
                            {lang === "hi" ? "हिसाब व भुगतान इतिहास (Payment Ledger)" : "Payment Ledger & Audit Trail"}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {lang === "hi" ? `कुल उधार: ${formatINR(entry.amount)}` : `Original Credit: ${formatINR(entry.amount)}`}
                          </span>
                        </div>

                        {/* Initial Credit Record */}
                        <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between text-[11px]">
                          <div>
                            <span className="font-bold text-slate-800">
                              {lang === "hi" ? "उधार दिया गया (Credit Issued)" : "Credit Issued"}
                            </span>
                            <div className="text-slate-400 mt-0.5">{entry.created_at} • {entry.items || "Goods"}</div>
                          </div>
                          <span className="font-bold text-rose-700">+{formatINR(entry.amount)}</span>
                        </div>

                        {/* List of received payments */}
                        {(!entry.payment_history || entry.payment_history.length === 0) ? (
                          <div className="p-3 bg-white/60 rounded-lg border border-dashed border-slate-200 text-center text-slate-400 text-[11px]">
                            {lang === "hi" ? "अभी तक कोई वसूली / भुगतान प्राप्त नहीं हुआ।" : "No payments received yet."}
                          </div>
                        ) : (
                          entry.payment_history.map((pmt, pIdx) => (
                            <div
                              key={pmt.id || pIdx}
                              className="p-2.5 bg-emerald-50/60 rounded-lg border border-emerald-200 flex items-center justify-between text-[11px]"
                            >
                              <div className="flex items-center gap-2">
                                <span className="w-5 h-5 rounded-full bg-emerald-200 text-emerald-800 flex items-center justify-center font-bold text-[10px]">
                                  ✓
                                </span>
                                <div>
                                  <div className="font-bold text-emerald-950">
                                    {lang === "hi" ? `भुगतान प्राप्त (${pmt.mode})` : `Payment Received (${pmt.mode})`}
                                  </div>
                                  <div className="text-emerald-700 text-[10px] mt-0.5">
                                    {pmt.date} {pmt.notes ? `• ${pmt.notes}` : ""}
                                  </div>
                                </div>
                              </div>
                              <span className="font-bold text-emerald-800 text-xs">
                                -{formatINR(pmt.amount)}
                              </span>
                            </div>
                          ))
                        )}

                        {/* Net Outstanding Summary */}
                        <div className="pt-1 border-t border-slate-200 flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-700">{lang === "hi" ? "वर्तमान बकाया (Net Due):" : "Net Remaining Due:"}</span>
                          <span className={balance <= 0 ? "text-emerald-700" : "text-slate-900"}>
                            {formatINR(balance)} {balance <= 0 && (lang === "hi" ? "(पूर्ण चुकता)" : "(Fully Settled)")}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* MODAL 1: नया उधार फॉर्म (MANUAL ADD) */}
      <AnimatePresence>
        {showManualModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-2xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200"
            >
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="font-bold text-slate-900 text-sm">
                  {lang === "hi" ? "नया उधार दर्ज करें (Add Credit)" : "Add New Customer Credit"}
                </h3>
                <button onClick={() => setShowManualModal(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleManualSubmit} className="p-5 space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {lang === "hi" ? "ग्राहक का नाम (Customer Name)*" : "Customer Name*"}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={lang === "hi" ? "जैसे: शर्मा जी / Ramesh" : "e.g. Ramesh / Sharma ji"}
                    value={manualForm.debtor_name}
                    onChange={(e) => setManualForm({ ...manualForm, debtor_name: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#002E6E]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {lang === "hi" ? "रकम (Amount ₹)*" : "Amount (₹)*"}
                    </label>
                    <input
                      type="number"
                      required
                      placeholder="₹ 1500"
                      value={manualForm.amount}
                      onChange={(e) => setManualForm({ ...manualForm, amount: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#002E6E]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {lang === "hi" ? "फोन नंबर (Phone)" : "Phone Number"}
                    </label>
                    <input
                      type="text"
                      placeholder="+91 98..."
                      value={manualForm.debtor_phone}
                      onChange={(e) => setManualForm({ ...manualForm, debtor_phone: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#002E6E]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {lang === "hi" ? "सामान (Items)" : "Goods Description"}
                  </label>
                  <input
                    type="text"
                    placeholder={lang === "hi" ? "जैसे: Saree, Suit, Cloth" : "e.g. Saree, Suit materials"}
                    value={manualForm.items}
                    onChange={(e) => setManualForm({ ...manualForm, items: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#002E6E]"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowManualModal(false)}
                    className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                  >
                    {lang === "hi" ? "रद्द करें" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingManual}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold"
                  >
                    {isSubmittingManual
                      ? (lang === "hi" ? "सहेज रहा है..." : "Saving...")
                      : (lang === "hi" ? "खाते में जोड़ें" : "Save to Khata")}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 2: पैसे मिले / RECORD PAYMENT */}
      <AnimatePresence>
        {selectedEntryForSettle && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-2xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl max-w-sm w-full overflow-hidden border border-slate-200"
            >
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="font-bold text-slate-900 text-sm">
                  {lang === "hi" ? "पैसे मिले (Record Received Payment)" : "Record Payment Received"}
                </h3>
                <button onClick={() => setSelectedEntryForSettle(null)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div className="text-slate-500 font-medium">{lang === "hi" ? "ग्राहक का नाम" : "Customer"}</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">{selectedEntryForSettle.debtor_name}</div>
                  <div className="text-slate-400 text-[11px] mt-1">
                    {lang === "hi"
                      ? `कुल बाकी: ${formatINR(selectedEntryForSettle.remaining ?? selectedEntryForSettle.amount)}`
                      : `Total Outstanding: ${formatINR(selectedEntryForSettle.remaining ?? selectedEntryForSettle.amount)}`}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {lang === "hi" ? "मिली हुई रकम (Amount Received ₹)" : "Amount Received (₹)"}
                  </label>
                  <input
                    type="number"
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-none focus:ring-1 focus:ring-[#002E6E]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {lang === "hi" ? "पेमेंट का तरीका (Payment Mode)" : "Payment Mode"}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "cash", label: lang === "hi" ? "नकद (Cash)" : "Cash" },
                      { id: "upi", label: "UPI / PhonePe" },
                      { id: "bank", label: lang === "hi" ? "बैंक ट्रांसफर" : "Bank Transfer" },
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setSettleMode(mode.id as any)}
                        className={cn(
                          "py-2 rounded-lg font-semibold text-center border transition text-xs",
                          settleMode === mode.id
                            ? "bg-[#002E6E] text-white border-[#002E6E]"
                            : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                        )}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedEntryForSettle(null)}
                    className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                  >
                    {lang === "hi" ? "रद्द करें" : "Cancel"}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSettle}
                    disabled={isSettling}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold"
                  >
                    {isSettling
                      ? (lang === "hi" ? "दर्ज हो रहा है..." : "Saving...")
                      : (lang === "hi" ? "भुगतान दर्ज करें" : "Confirm Payment")}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 3: वॉट्सऐप तगादा (WHATSAPP REMINDER) */}
      <AnimatePresence>
        {reminderTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-2xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200"
            >
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-emerald-50 text-emerald-900">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-emerald-700" />
                  <h3 className="font-bold text-sm">
                    {lang === "hi" ? "वॉट्सऐप तगादा भेजें (Send Reminder)" : "Send WhatsApp Payment Reminder"}
                  </h3>
                </div>
                <button onClick={() => setReminderTarget(null)} className="text-emerald-700 hover:text-emerald-900">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>
                    {lang === "hi" ? "ग्राहक: " : "Customer: "}
                    <strong className="text-slate-900">{reminderTarget.debtor_name}</strong>
                  </span>
                  <span>
                    {lang === "hi" ? "फोन: " : "Phone: "}
                    <strong className="font-mono">{reminderTarget.debtor_phone || "+91 9876543210"}</strong>
                  </span>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {lang === "hi" ? "मैसेज का प्रारूप (Message Draft):" : "Message Draft:"}
                  </label>
                  <textarea
                    rows={5}
                    value={reminderDraft}
                    onChange={(e) => setReminderDraft(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 leading-relaxed focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </div>

                <div className="p-2.5 bg-sky-50 border border-sky-200 rounded-lg text-[11px] text-sky-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0" />
                  <span>
                    {lang === "hi"
                      ? "यह संदेश सीधे ग्राहक के वॉट्सऐप पर खुलेगा। कोई पैसा या मैसेज बिना आपकी मंजूरी के नहीं जाता।"
                      : "This message will open directly in WhatsApp for you to review and send."}
                  </span>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReminderTarget(null)}
                    className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                  >
                    {lang === "hi" ? "बंद करें" : "Close"}
                  </button>
                  <a
                    href={`https://wa.me/${(reminderTarget.debtor_phone || "919876543210").replace(/[^0-9]/g, "")}?text=${encodeURIComponent(reminderDraft)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setReminderTarget(null)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{lang === "hi" ? "वॉट्सऐप पर भेजें" : "Open in WhatsApp"}</span>
                  </a>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
