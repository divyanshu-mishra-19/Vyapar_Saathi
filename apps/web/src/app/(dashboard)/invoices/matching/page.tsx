"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { formatINR, DEMO_MERCHANT_ID, API_BASE_URL } from "@/lib/constants";
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  RefreshCw,
  Search,
  Filter,
  Check,
  X,
  Building2,
  AlertTriangle,
  Sparkles,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  Info,
  Calendar,
  Layers,
} from "lucide-react";

interface StatementTxn {
  id: string;
  merchant_id: string;
  statement_name: string;
  transaction_date: string;
  description: string;
  reference_number: string;
  amount: number;
  transaction_type: string;
  suggested_invoice_id?: string | null;
  matched_invoice_id?: string | null;
  match_status: "pending" | "matched" | "ignored";
  confidence: "high" | "medium" | "none" | "duplicate";
  match_reason: string;
  suggested_invoice?: {
    id: string;
    invoice_number: string;
    customer_name: string;
    total: number;
    remaining: number;
    due_date: string;
    status: string;
  } | null;
  created_at: string;
}

interface OpenInvoiceOption {
  id: string;
  invoice_number: string;
  customer_name: string;
  remaining: number;
  total: number;
  status: string;
}

const SAMPLE_CSV = `Date,Narration,Reference,Credit
2024-04-12,NEFT CR-HDFC0001234-SHARMAJI TRADERS-INV2024001,N1032488192,125000.00
2024-04-13,UPI/410389128391/GUPTA ELECTRICALS/INV2024002,UPI410389128391,32000.00
2024-04-14,RTGS CR-KKBK0000112-VERMA HARDWARE-PARTIAL,R041499281,40000.00
2024-04-15,CHQ DEP 881921 PATEL ENTERPRISES INV2024006,CHQ881921,85000.00
2024-04-16,IMPS/410519823101/UNKNOWN SENDER/DIRECT TRANSFER,IMPS41051982,15000.00`;

export default function PaymentMatchingPage() {
  const [transactions, setTransactions] = useState<StatementTxn[]>([]);
  const [openInvoices, setOpenInvoices] = useState<OpenInvoiceOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterConfidence, setFilterConfidence] = useState<string>("all");
  const [selectedTxnForConfirm, setSelectedTxnForConfirm] = useState<StatementTxn | null>(null);
  const [manualInvoiceId, setManualInvoiceId] = useState<string>("");
  const [paymentMode, setPaymentMode] = useState<string>("bank_transfer");
  const [paymentNote, setPaymentNote] = useState<string>("");
  const [isSubmittingConfirm, setIsSubmittingConfirm] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [rawCsvInput, setRawCsvInput] = useState<string>("");
  const [statementFileName, setStatementFileName] = useState("HDFC_Bank_Current_A_C.csv");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch transactions and open invoices
  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Fetch statement transactions
      const resStmt = await fetch(`${API_BASE_URL}/api/invoices/${DEMO_MERCHANT_ID}/statements/transactions`);
      if (resStmt.ok) {
        const data = await resStmt.json();
        setTransactions(data.transactions || []);
      }

      // 2. Fetch invoices for manual dropdown matching
      const resInv = await fetch(`${API_BASE_URL}/api/invoices/${DEMO_MERCHANT_ID}?status=all`);
      if (resInv.ok) {
        const data = await resInv.json();
        const active = (data.invoices || [])
          .filter((inv: any) => inv.status !== "paid")
          .map((inv: any) => ({
            id: inv.id,
            invoice_number: inv.invoice_number,
            customer_name: inv.customer_name,
            remaining: inv.remaining ?? (inv.total - (inv.amount_paid || 0)),
            total: inv.total,
            status: inv.status,
          }));
        setOpenInvoices(active);
      }
    } catch (err) {
      console.error("Error loading matching data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Handle statement parsing & import
  const handleParseAndImport = async (csvContent: string, fileName: string) => {
    setIsImporting(true);
    setErrorToast(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${DEMO_MERCHANT_ID}/statements/parse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          statement_name: fileName,
          csv_text: csvContent,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Failed to parse bank statement");
      }

      const result = await res.json();
      setSuccessToast(`Successfully imported & matched ${result.transactions_imported} transactions from ${fileName}!`);
      setShowUploadModal(false);
      await fetchData();
    } catch (err: any) {
      setErrorToast(err.message || "Failed to import statement");
    } finally {
      setIsImporting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatementFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setRawCsvInput(text);
      handleParseAndImport(text, file.name);
    };
    reader.readAsText(file);
  };

  const handleLoadSampleStatement = () => {
    setStatementFileName("HDFC_Bank_Current_APR2024.csv");
    setRawCsvInput(SAMPLE_CSV);
    handleParseAndImport(SAMPLE_CSV, "HDFC_Bank_Current_APR2024.csv");
  };

  // Open confirmation modal for a transaction
  const openConfirmModal = (txn: StatementTxn) => {
    setSelectedTxnForConfirm(txn);
    setManualInvoiceId(txn.suggested_invoice?.id || txn.suggested_invoice_id || (openInvoices[0]?.id ?? ""));
    // Detect mode from narration
    const desc = txn.description.toUpperCase();
    if (desc.includes("UPI")) setPaymentMode("upi");
    else if (desc.includes("RTGS")) setPaymentMode("rtgs");
    else if (desc.includes("NEFT")) setPaymentMode("neft");
    else if (desc.includes("IMPS")) setPaymentMode("imps");
    else if (desc.includes("CHQ") || desc.includes("CHEQUE")) setPaymentMode("cheque");
    else setPaymentMode("bank_transfer");

    setPaymentNote(`Matched from bank statement: ${txn.statement_name} (UTR/Ref: ${txn.reference_number})`);
  };

  // Confirm match and apply payment
  const handleConfirmMatch = async () => {
    if (!selectedTxnForConfirm || !manualInvoiceId) return;
    setIsSubmittingConfirm(true);
    setErrorToast(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/invoices/${DEMO_MERCHANT_ID}/statements/confirm-match`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          statement_transaction_id: selectedTxnForConfirm.id,
          invoice_id: manualInvoiceId,
          amount: selectedTxnForConfirm.amount,
          payment_mode: paymentMode,
          reference_number: selectedTxnForConfirm.reference_number,
          notes: paymentNote,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Failed to confirm match and record payment");
      }

      const result = await res.json();
      setSuccessToast(`Payment confirmed! ${result.message}`);
      setSelectedTxnForConfirm(null);
      await fetchData();
    } catch (err: any) {
      setErrorToast(err.message || "Could not confirm payment match");
    } finally {
      setIsSubmittingConfirm(false);
    }
  };

  // Filter and search
  const filteredTransactions = useMemo(() => {
    return transactions.filter((txn) => {
      // Filter by confidence or match status
      if (filterConfidence === "high" && txn.confidence !== "high") return false;
      if (filterConfidence === "medium" && txn.confidence !== "medium") return false;
      if (filterConfidence === "none" && txn.confidence !== "none") return false;
      if (filterConfidence === "matched" && txn.match_status !== "matched") return false;
      if (filterConfidence === "pending" && txn.match_status !== "pending") return false;

      // Filter by search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesDesc = txn.description.toLowerCase().includes(q);
        const matchesRef = txn.reference_number.toLowerCase().includes(q);
        const matchesCust = txn.suggested_invoice?.customer_name.toLowerCase().includes(q) ?? false;
        const matchesInv = txn.suggested_invoice?.invoice_number.toLowerCase().includes(q) ?? false;
        return matchesDesc || matchesRef || matchesCust || matchesInv;
      }

      return true;
    });
  }, [transactions, filterConfidence, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const totalCredits = transactions.reduce((sum, t) => sum + t.amount, 0);
    const highMatches = transactions.filter((t) => t.confidence === "high" && t.match_status === "pending").length;
    const reviewNeeded = transactions.filter((t) => (t.confidence === "medium" || t.confidence === "none") && t.match_status === "pending").length;
    const confirmedMatched = transactions.filter((t) => t.match_status === "matched").length;
    return { totalCredits, highMatches, reviewNeeded, confirmedMatched };
  }, [transactions]);

  // Target invoice for modal preview
  const selectedTargetInvoice = useMemo(() => {
    return openInvoices.find((inv) => inv.id === manualInvoiceId) || selectedTxnForConfirm?.suggested_invoice || null;
  }, [openInvoices, manualInvoiceId, selectedTxnForConfirm]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-16">
      {/* Toast notifications */}
      <AnimatePresence>
        {successToast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-5 py-3 rounded-xl shadow-xl flex items-center gap-3 text-sm font-medium"
          >
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <span>{successToast}</span>
            <button onClick={() => setSuccessToast(null)} className="ml-2 hover:opacity-80">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
        {errorToast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-5 right-5 z-50 bg-rose-600 text-white px-5 py-3 rounded-xl shadow-xl flex items-center gap-3 text-sm font-medium"
          >
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{errorToast}</span>
            <button onClick={() => setErrorToast(null)} className="ml-2 hover:opacity-80">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <Link href="/dashboard" className="hover:text-slate-800 transition">Dashboard</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link href="/invoices" className="hover:text-slate-800 transition">Receivables</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#002E6E] font-semibold">Payment Matching</span>
        </div>

        {/* Header & Primary Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Bank Statement Payment Matching</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                Rule-Based Reconciliation
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-1">
              Import incoming credits from your bank statement (CSV) and match them with open B2B invoices.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleLoadSampleStatement}
              disabled={isImporting}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 shadow-sm transition active:scale-95 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Load Sample HDFC Statement</span>
            </button>

            <button
              onClick={() => setShowUploadModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#002E6E] hover:bg-[#002352] text-white shadow-sm transition active:scale-95"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Import Bank Statement (CSV)</span>
            </button>
          </div>
        </div>

        {/* Clear Notice Banner - Honest Integration Statement */}
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-sky-700 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-sky-900 leading-relaxed">
            <span className="font-semibold text-sky-950">Safe, Manual File Import Only:</span> We do not require your net banking passwords or screen-scrape your account. Upload your official statement CSV from HDFC, ICICI, SBI, Axis, Kotak, or payment aggregators. VyaparSaathi compares narrations, UTRs, and credit amounts to suggest matching invoices. <span className="font-semibold underline">No payment is recorded without your explicit confirmation.</span>
          </div>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500 font-medium">Total Imported Credits</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{formatINR(stats.totalCredits)}</div>
            <div className="text-[11px] text-slate-400 mt-1">{transactions.length} statement records</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/20 shadow-sm">
            <div className="text-xs text-emerald-800 font-medium flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              High Confidence Matches
            </div>
            <div className="text-xl font-bold text-emerald-700 mt-1">{stats.highMatches}</div>
            <div className="text-[11px] text-emerald-600 mt-1">Exact name, invoice # or balance</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/20 shadow-sm">
            <div className="text-xs text-amber-800 font-medium flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Review Needed
            </div>
            <div className="text-xl font-bold text-amber-700 mt-1">{stats.reviewNeeded}</div>
            <div className="text-[11px] text-amber-600 mt-1">Partial or amount-only matches</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-blue-200 bg-blue-50/20 shadow-sm">
            <div className="text-xs text-blue-800 font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
              Confirmed & Applied
            </div>
            <div className="text-xl font-bold text-blue-700 mt-1">{stats.confirmedMatched}</div>
            <div className="text-[11px] text-blue-600 mt-1">Audited to invoice ledger</div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search narration, UTR, or customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#002E6E] text-slate-800"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <span className="text-xs text-slate-500 font-medium flex items-center gap-1 pl-1">
              <Filter className="w-3.5 h-3.5" /> Filter:
            </span>
            {[
              { id: "all", label: "All Records" },
              { id: "high", label: "High Confidence" },
              { id: "medium", label: "Review Needed" },
              { id: "none", label: "Unmatched" },
              { id: "matched", label: "Confirmed" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterConfidence(tab.id)}
                className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                  filterConfidence === tab.id
                    ? "bg-[#002E6E] text-white shadow-xs"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Transactions & Match Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">Imported Statement Entries</h2>
              <span className="text-xs text-slate-500 font-normal">
                ({filteredTransactions.length} of {transactions.length})
              </span>
            </div>
            <button
              onClick={fetchData}
              className="p-1.5 hover:bg-slate-100 text-slate-500 rounded-lg transition"
              title="Refresh list"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-500 text-xs">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#002E6E] mb-2" />
              Loading bank transactions & invoices...
            </div>
          ) : filteredTransactions.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <FileText className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">No statement transactions found</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Upload your bank statement CSV or click "Load Sample HDFC Statement" above to preview auto-matching with open B2B invoices.
              </p>
              <button
                onClick={handleLoadSampleStatement}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#002E6E] text-white text-xs font-medium rounded-lg hover:bg-[#002352]"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                Load Sample HDFC Statement
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Date / Ref No</th>
                    <th className="py-3 px-4">Bank Narration</th>
                    <th className="py-3 px-4 text-right">Amount Received</th>
                    <th className="py-3 px-4">Suggested Invoice Match</th>
                    <th className="py-3 px-4">Confidence & Rationale</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.map((txn) => {
                    const isMatched = txn.match_status === "matched";
                    const isHigh = txn.confidence === "high";
                    const isMed = txn.confidence === "medium";
                    const isNone = txn.confidence === "none";

                    return (
                      <tr key={txn.id} className={`hover:bg-slate-50/80 transition ${isMatched ? "bg-slate-50/50" : ""}`}>
                        {/* Date & Ref */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{txn.transaction_date}</div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">{txn.reference_number}</div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[120px]">{txn.statement_name}</div>
                        </td>

                        {/* Narration */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-medium text-slate-900 break-words leading-snug">{txn.description}</div>
                        </td>

                        {/* Amount */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <span className="font-bold text-emerald-700 text-sm">
                            +{formatINR(txn.amount)}
                          </span>
                        </td>

                        {/* Suggested Match */}
                        <td className="py-3.5 px-4 max-w-xs">
                          {isMatched ? (
                            <div className="flex items-center gap-1.5 text-blue-700 font-medium">
                              <CheckCircle2 className="w-4 h-4 text-blue-600 flex-shrink-0" />
                              <span>Reconciled to invoice</span>
                            </div>
                          ) : txn.suggested_invoice ? (
                            <div className="space-y-0.5">
                              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                <span>{txn.suggested_invoice.customer_name}</span>
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-mono">
                                  {txn.suggested_invoice.invoice_number}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Outstanding: <span className="font-semibold text-slate-700">{formatINR(txn.suggested_invoice.remaining)}</span>
                                {" "}of {formatINR(txn.suggested_invoice.total)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">No suggestion found</span>
                          )}
                        </td>

                        {/* Confidence & Rationale */}
                        <td className="py-3.5 px-4 max-w-sm">
                          {isMatched ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                              <Check className="w-3 h-3" /> Payment Applied
                            </span>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                {isHigh && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                    <Sparkles className="w-3 h-3" /> High Confidence
                                  </span>
                                )}
                                {isMed && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                    Review Needed
                                  </span>
                                )}
                                {isNone && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                                    Unmatched
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-600 leading-tight">
                                {txn.match_reason}
                              </p>
                            </div>
                          )}
                        </td>

                        {/* Action Buttons */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {isMatched ? (
                            <span className="text-[11px] font-medium text-slate-400">Done</span>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              {txn.suggested_invoice ? (
                                <button
                                  onClick={() => openConfirmModal(txn)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition active:scale-95"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Confirm Match</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => openConfirmModal(txn)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white shadow-xs transition active:scale-95"
                                >
                                  <span>Manual Match</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Upload Bank Statement Modal */}
      <AnimatePresence>
        {showUploadModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200"
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2">
                  <UploadCloud className="w-5 h-5 text-[#002E6E]" />
                  <h3 className="font-bold text-slate-900 text-sm">Upload Bank Statement (CSV)</h3>
                </div>
                <button
                  onClick={() => setShowUploadModal(false)}
                  className="text-slate-400 hover:text-slate-600 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-[#002E6E] rounded-xl p-8 text-center cursor-pointer bg-slate-50/50 hover:bg-blue-50/30 transition group"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                  <UploadCloud className="w-10 h-10 mx-auto text-slate-400 group-hover:text-[#002E6E] transition mb-2" />
                  <p className="text-xs font-semibold text-slate-800">
                    Click to browse or drop your bank statement file here
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Supports HDFC, ICICI, SBI, Axis, Kotak, Razorpay, Paytm CSV exports.
                  </p>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
                  <span>Want to test immediately?</span>
                  <button
                    onClick={handleLoadSampleStatement}
                    disabled={isImporting}
                    className="text-[#002E6E] hover:underline font-semibold flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    Load Sample Statement Data
                  </button>
                </div>
              </div>

              <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
                <button
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200 transition"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Confirmation & Application Modal */}
      <AnimatePresence>
        {selectedTxnForConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200"
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Confirm Payment Match</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Review and apply this bank credit to the selected invoice.
                  </p>
                </div>
                <button
                  onClick={() => setSelectedTxnForConfirm(null)}
                  className="text-slate-400 hover:text-slate-600 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs">
                {/* Statement Credit Overview */}
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Credit Amount</span>
                    <span className="text-base font-bold text-emerald-700">
                      +{formatINR(selectedTxnForConfirm.amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="text-slate-400">Txn Date</span>
                    <span className="font-medium">{selectedTxnForConfirm.transaction_date}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="text-slate-400">Reference / UTR</span>
                    <span className="font-mono text-slate-800">{selectedTxnForConfirm.reference_number}</span>
                  </div>
                  <div className="pt-1 text-[11px] text-slate-500 border-t border-slate-200">
                    <span className="font-semibold text-slate-600">Narration:</span> {selectedTxnForConfirm.description}
                  </div>
                </div>

                {/* Target Invoice Selector */}
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Apply to Invoice:
                  </label>
                  <select
                    value={manualInvoiceId}
                    onChange={(e) => setManualInvoiceId(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-medium focus:outline-none focus:ring-1 focus:ring-[#002E6E]"
                  >
                    {openInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.customer_name} — {inv.invoice_number} (Outstanding: {formatINR(inv.remaining)})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Balance Impact Preview */}
                {selectedTargetInvoice && (
                  <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-3.5 space-y-2">
                    <div className="font-semibold text-blue-900 text-[11px] uppercase tracking-wide">
                      Invoice Balance Impact
                    </div>
                    <div className="flex items-center justify-between text-slate-700">
                      <span>Current Outstanding:</span>
                      <span className="font-semibold">{formatINR(selectedTargetInvoice.remaining)}</span>
                    </div>
                    <div className="flex items-center justify-between text-emerald-700 font-semibold">
                      <span>Applying Payment:</span>
                      <span>-{formatINR(selectedTxnForConfirm.amount)}</span>
                    </div>
                    <div className="pt-1 border-t border-blue-200 flex items-center justify-between font-bold">
                      <span className="text-slate-800">New Balance Due:</span>
                      <span className={selectedTargetInvoice.remaining - selectedTxnForConfirm.amount <= 0.01 ? "text-emerald-700" : "text-amber-700"}>
                        {formatINR(Math.max(0, selectedTargetInvoice.remaining - selectedTxnForConfirm.amount))}
                        {selectedTargetInvoice.remaining - selectedTxnForConfirm.amount <= 0.01 && " (Fully Settled)"}
                      </span>
                    </div>
                  </div>
                )}

                {/* Payment Mode & Note */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
                    >
                      <option value="neft">NEFT</option>
                      <option value="rtgs">RTGS</option>
                      <option value="imps">IMPS</option>
                      <option value="upi">UPI</option>
                      <option value="cheque">Cheque</option>
                      <option value="bank_transfer">Bank Transfer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Audit Note</label>
                    <input
                      type="text"
                      value={paymentNote}
                      onChange={(e) => setPaymentNote(e.target.value)}
                      placeholder="Audit note"
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
                    />
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2 text-[11px] text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
                  <div>
                    This action will reduce the customer's balance and create an immutable audit record in the invoice timeline.
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedTxnForConfirm(null)}
                  disabled={isSubmittingConfirm}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-200 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmMatch}
                  disabled={isSubmittingConfirm || !manualInvoiceId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition active:scale-95 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>{isSubmittingConfirm ? "Applying..." : "Confirm & Apply Payment"}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

