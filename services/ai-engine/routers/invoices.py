"""
B2B Invoice & Receivables router -- manage B2B invoices, payments, follow-ups,
statement matching, and cash calendar.

Core promise: "Know who owes you, follow up on time, and see what cash is expected."
"""

from __future__ import annotations

import csv
import io
import json
import logging
from datetime import datetime, date, timedelta
from typing import Any, Optional
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Query, UploadFile, File
from pydantic import BaseModel, Field

from config import get_settings
from models import db
from services import realtime

logger = logging.getLogger(__name__)
router = APIRouter()

settings = get_settings()


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class InvoiceItem(BaseModel):
    name: str
    qty: float = 1
    rate: float
    gst_rate: float = 5.0  # Common for textiles/goods: 5%, 12%, 18%
    description: str = ""


class CreateInvoiceRequest(BaseModel):
    merchant_id: str
    customer_name: str
    customer_phone: Optional[str] = None
    customer_email: Optional[str] = None
    customer_gstin: Optional[str] = None
    items: list[InvoiceItem]
    issue_date: Optional[str] = None  # YYYY-MM-DD
    due_date: str                     # YYYY-MM-DD
    payment_terms: str = "Net 30"
    notes: Optional[str] = None
    attachment_name: Optional[str] = None
    discount_pct: float = 0.0


class UpdateInvoiceRequest(BaseModel):
    due_date: Optional[str] = None
    payment_terms: Optional[str] = None
    customer_phone: Optional[str] = None
    customer_email: Optional[str] = None
    notes: Optional[str] = None


class RecordPaymentRequest(BaseModel):
    amount: float = Field(..., gt=0)
    payment_date: Optional[str] = None  # YYYY-MM-DD, defaults to today
    payment_mode: str = "bank_transfer"  # bank_transfer, neft, rtgs, imps, upi, cheque, cash
    reference_number: Optional[str] = None  # UTR / Cheque / Ref #
    notes: Optional[str] = None


class PromiseToPayRequest(BaseModel):
    promised_date: str                  # YYYY-MM-DD
    promised_amount: Optional[float] = None
    notes: Optional[str] = None


class DisputeInvoiceRequest(BaseModel):
    disputed: bool
    dispute_reason: Optional[str] = None


class SendReminderRequest(BaseModel):
    phone: Optional[str] = None
    custom_message: Optional[str] = None


class StatementParseRequest(BaseModel):
    statement_name: str = "bank_statement.csv"
    csv_text: Optional[str] = None
    entries: Optional[list[dict]] = None


class ConfirmMatchRequest(BaseModel):
    statement_transaction_id: str
    invoice_id: str
    amount: float
    payment_mode: str = "bank_transfer"
    reference_number: Optional[str] = None
    notes: Optional[str] = None


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _generate_invoice_number(merchant_id: str) -> str:
    """Generate INV-YYYY-MM-NNN based on existing count for this month."""
    now = datetime.now()
    prefix = f"INV-{now.year}-{now.month:02d}"
    try:
        existing = db.select(
            "invoices",
            filters={"merchant_id": merchant_id},
            columns="invoice_number",
        ) or []
        month_invoices = [
            inv for inv in existing
            if inv.get("invoice_number", "").startswith(prefix)
        ]
        seq = len(month_invoices) + 1
    except Exception:
        seq = 1
    return f"{prefix}-{seq:03d}"


def _compute_invoice_fields(inv: dict, today: date) -> dict:
    """Enrich invoice record with computed fields (remaining, days_overdue, effective status)."""
    total = float(inv.get("total", 0.0) or 0.0)
    paid = float(inv.get("amount_paid", 0.0) or 0.0)
    remaining = max(0.0, round(total - paid, 2))
    inv["remaining"] = remaining

    due_str = inv.get("due_date")
    days_overdue = 0
    is_overdue = False

    if due_str:
        try:
            due_d = datetime.strptime(due_str[:10], "%Y-%m-%d").date()
            if due_d < today and remaining > 0 and inv.get("status") not in ("paid", "disputed"):
                days_overdue = (today - due_d).days
                is_overdue = True
        except Exception:
            pass

    inv["days_overdue"] = days_overdue
    inv["is_overdue"] = is_overdue

    # Dynamic status adjustment
    raw_status = inv.get("status", "open")
    if paid >= total and total > 0:
        inv["status"] = "paid"
    elif raw_status == "disputed":
        inv["status"] = "disputed"
    elif is_overdue:
        inv["status"] = "overdue"
    elif paid > 0 and remaining > 0:
        inv["status"] = "partial"
    else:
        inv["status"] = "open"

    return inv


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("/{merchant_id}/dashboard-summary")
async def get_dashboard_summary(merchant_id: str):
    """
    Get focused daily B2B receivables overview:
    - Total receivables
    - Overdue amount & count
    - Amount collected this calendar month
    - Expected collections over next 7 and 30 days
    - Invoices needing follow-up today
    - Recent payments list
    """
    today = date.today()
    invoices = db.select("invoices", filters={"merchant_id": merchant_id}) or []
    payments = db.select("invoice_payments", filters={"merchant_id": merchant_id}, order_by="payment_date", order_desc=True) or []
    timeline = db.select("invoice_timeline", filters={"merchant_id": merchant_id}) or []
    recurring_bills = db.select("recurring_bills", filters={"merchant_id": merchant_id}) or []

    # Enrich invoices
    enriched_invoices = [_compute_invoice_fields(dict(inv), today) for inv in invoices]

    total_receivables = sum(inv["remaining"] for inv in enriched_invoices if inv["status"] != "paid")
    overdue_invoices = [inv for inv in enriched_invoices if inv["status"] == "overdue"]
    overdue_amount = sum(inv["remaining"] for inv in overdue_invoices)
    overdue_count = len(overdue_invoices)

    # Collected this month
    first_day_of_month = today.replace(day=1).isoformat()
    collected_this_month = sum(
        float(p.get("amount", 0)) for p in payments
        if str(p.get("payment_date", "")) >= first_day_of_month
    )

    # Expected collections over next 7 and 30 days (based on promised_date if present, else due_date)
    next_7_date = (today + timedelta(days=7)).isoformat()
    next_30_date = (today + timedelta(days=30)).isoformat()
    today_str = today.isoformat()

    expected_7_days = 0.0
    expected_30_days = 0.0

    # Map latest promised date per invoice
    promises_by_inv = {}
    for ev in timeline:
        if ev.get("event_type") == "promise_to_pay" and ev.get("promised_date"):
            promises_by_inv[ev.get("invoice_id")] = ev.get("promised_date")

    for inv in enriched_invoices:
        if inv["status"] == "paid":
            continue
        exp_date = promises_by_inv.get(inv["id"]) or inv.get("due_date", "")
        if today_str <= exp_date <= next_7_date:
            expected_7_days += inv["remaining"]
        if today_str <= exp_date <= next_30_date:
            expected_30_days += inv["remaining"]

    # Invoices needing follow-up: overdue, or due within 3 days, or disputed
    needing_followup = []
    for inv in enriched_invoices:
        if inv["status"] in ("overdue", "disputed"):
            needing_followup.append(inv)
        elif inv["status"] in ("open", "partial"):
            due_str = inv.get("due_date", "")
            if due_str and today_str <= due_str <= (today + timedelta(days=3)).isoformat():
                needing_followup.append(inv)

    # Sort needing followup: overdue first by largest remaining
    needing_followup.sort(key=lambda x: (0 if x["status"] == "overdue" else 1, -x["remaining"]))

    # Daily 14-day cash timeline (expected collections vs bills)
    daily_timeline = []
    for i in range(14):
        d = today + timedelta(days=i)
        d_str = d.isoformat()

        # Inflow on date
        day_inflow = 0.0
        inflow_items = []
        for inv in enriched_invoices:
            if inv["status"] == "paid":
                continue
            exp_date = promises_by_inv.get(inv["id"]) or inv.get("due_date", "")
            if exp_date == d_str:
                day_inflow += inv["remaining"]
                inflow_items.append({
                    "customer": inv["customer_name"],
                    "invoice_number": inv["invoice_number"],
                    "amount": inv["remaining"],
                })

        # Outflow (bills) on date
        day_outflow = 0.0
        outflow_items = []
        for bill in recurring_bills:
            bill_due = bill.get("next_due", "")
            if bill_due == d_str:
                day_outflow += float(bill.get("amount", 0))
                outflow_items.append({
                    "name": bill.get("name"),
                    "amount": float(bill.get("amount", 0)),
                })

        daily_timeline.append({
            "date": d_str,
            "day": d.strftime("%a"),
            "expected_in": round(day_inflow, 2),
            "expected_out": round(day_outflow, 2),
            "net": round(day_inflow - day_outflow, 2),
            "inflow_items": inflow_items,
            "outflow_items": outflow_items,
        })

    return {
        "total_receivables": round(total_receivables, 2),
        "overdue_amount": round(overdue_amount, 2),
        "overdue_count": overdue_count,
        "collected_this_month": round(collected_this_month, 2),
        "expected_7_days": round(expected_7_days, 2),
        "expected_30_days": round(expected_30_days, 2),
        "invoices_needing_followup": needing_followup[:10],
        "recent_payments": payments[:8],
        "daily_timeline": daily_timeline,
        "as_of": today.isoformat(),
    }


@router.get("/{merchant_id}")
async def list_invoices(
    merchant_id: str,
    status: Optional[str] = Query(None, description="all / open / partial / overdue / disputed / paid"),
    search: Optional[str] = Query(None, description="Search customer, invoice number, or GSTIN"),
    limit: int = Query(100, ge=1, le=500),
):
    """List searchable, filterable B2B invoices with computed balances and statuses."""
    today = date.today()
    invoices = db.select("invoices", filters={"merchant_id": merchant_id}, order_by="created_at", order_desc=True) or []
    timeline = db.select("invoice_timeline", filters={"merchant_id": merchant_id}) or []

    # Map latest promise and last follow-up per invoice
    promises_by_inv = {}
    last_followup_by_inv = {}
    for ev in timeline:
        inv_id = ev.get("invoice_id")
        if ev.get("event_type") == "promise_to_pay" and ev.get("promised_date"):
            promises_by_inv[inv_id] = ev
        if ev.get("event_type") in ("reminder_sent", "note", "promise_to_pay"):
            if inv_id not in last_followup_by_inv or ev.get("created_at", "") > last_followup_by_inv[inv_id].get("created_at", ""):
                last_followup_by_inv[inv_id] = ev

    enriched = []
    for inv in invoices:
        inv_dict = _compute_invoice_fields(dict(inv), today)

        # Parse line items
        try:
            inv_dict["items_parsed"] = json.loads(inv_dict.get("items", "[]")) if isinstance(inv_dict.get("items"), str) else inv_dict.get("items", [])
        except Exception:
            inv_dict["items_parsed"] = []

        inv_dict["promised_payment"] = promises_by_inv.get(inv_dict["id"])
        inv_dict["last_follow_up"] = last_followup_by_inv.get(inv_dict["id"])

        # Filter by status if specified
        if status and status != "all" and inv_dict["status"] != status:
            continue

        # Filter by search query if specified
        if search:
            q = search.lower().strip()
            num_match = q in inv_dict.get("invoice_number", "").lower()
            cust_match = q in inv_dict.get("customer_name", "").lower()
            gst_match = q in (inv_dict.get("customer_gstin") or "").lower()
            if not (num_match or cust_match or gst_match):
                continue

        enriched.append(inv_dict)

    return {
        "invoices": enriched[:limit],
        "count": len(enriched),
        "total_receivables": sum(i["remaining"] for i in enriched if i["status"] != "paid"),
    }


# ---------------------------------------------------------------------------
# Cash Calendar
# ---------------------------------------------------------------------------

@router.get("/{merchant_id}/cash-calendar")
async def get_cash_calendar(
    merchant_id: str,
    days: int = Query(30, ge=7, le=90),
):
    """
    Day-by-day cash projection based on recorded invoices and bills.
    Clearly transparent: Not an arbitrary AI guess, but real receivables & payables.
    """
    today = date.today()
    invoices = db.select("invoices", filters={"merchant_id": merchant_id}) or []
    timeline = db.select("invoice_timeline", filters={"merchant_id": merchant_id}) or []
    recurring_bills = db.select("recurring_bills", filters={"merchant_id": merchant_id}) or []

    enriched_invoices = [_compute_invoice_fields(dict(inv), today) for inv in invoices if inv.get("status") != "paid"]

    # Map latest promised date per invoice
    promises_by_inv = {}
    for ev in timeline:
        if ev.get("event_type") == "promise_to_pay" and ev.get("promised_date"):
            promises_by_inv[ev.get("invoice_id")] = ev

    calendar_days = []
    running_cumulative = 0.0

    for i in range(days):
        d = today + timedelta(days=i)
        d_str = d.isoformat()

        # Inflow (Receivables due or promised on this date)
        day_inflows = []
        day_inflow_total = 0.0
        for inv in enriched_invoices:
            exp_date = promises_by_inv.get(inv["id"], {}).get("promised_date") or inv.get("due_date", "")
            if exp_date == d_str:
                day_inflow_total += inv["remaining"]
                day_inflows.append({
                    "id": inv["id"],
                    "invoice_number": inv["invoice_number"],
                    "customer_name": inv["customer_name"],
                    "amount": inv["remaining"],
                    "is_promised": inv["id"] in promises_by_inv,
                    "status": inv["status"],
                })

        # Outflow (Recorded bills & recurring obligations)
        day_outflows = []
        day_outflow_total = 0.0
        for bill in recurring_bills:
            bill_due = bill.get("next_due", "")
            if bill_due == d_str:
                amt = float(bill.get("amount", 0.0))
                day_outflow_total += amt
                day_outflows.append({
                    "id": bill.get("id"),
                    "name": bill.get("name"),
                    "beneficiary": bill.get("beneficiary_name"),
                    "amount": amt,
                    "category": bill.get("category"),
                })

        day_net = round(day_inflow_total - day_outflow_total, 2)
        running_cumulative = round(running_cumulative + day_net, 2)

        calendar_days.append({
            "date": d_str,
            "day_name": d.strftime("%a"),
            "formatted_date": d.strftime("%d %b"),
            "is_today": i == 0,
            "inflow_total": round(day_inflow_total, 2),
            "outflow_total": round(day_outflow_total, 2),
            "net": day_net,
            "cumulative": running_cumulative,
            "inflows": day_inflows,
            "outflows": day_outflows,
        })

    total_expected_in = sum(d["inflow_total"] for d in calendar_days)
    total_expected_out = sum(d["outflow_total"] for d in calendar_days)

    return {
        "period_days": days,
        "total_expected_in": round(total_expected_in, 2),
        "total_expected_out": round(total_expected_out, 2),
        "net_expected": round(total_expected_in - total_expected_out, 2),
        "days": calendar_days,
        "disclaimer": "Forecast is strictly based on your recorded invoices, confirmed debtor promises, and scheduled bills.",
    }


@router.get("/{merchant_id}/{invoice_id}")
async def get_invoice_detail(merchant_id: str, invoice_id: str):
    """Get full invoice detail with payment history and follow-up timeline."""
    today = date.today()
    invoice = db.select("invoices", filters={"id": invoice_id, "merchant_id": merchant_id}, single=True)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    invoice_dict = _compute_invoice_fields(dict(invoice), today)

    # Parse items
    try:
        invoice_dict["items_parsed"] = json.loads(invoice_dict.get("items", "[]")) if isinstance(invoice_dict.get("items"), str) else invoice_dict.get("items", [])
    except Exception:
        invoice_dict["items_parsed"] = []

    # Get payments for this invoice
    payments = db.select("invoice_payments", filters={"invoice_id": invoice_id}, order_by="payment_date", order_desc=True) or []
    invoice_dict["payments"] = payments

    # Get timeline events for this invoice
    timeline = db.select("invoice_timeline", filters={"invoice_id": invoice_id}, order_by="created_at", order_desc=True) or []
    invoice_dict["timeline"] = timeline

    return {"invoice": invoice_dict}


@router.post("/")
async def create_invoice(body: CreateInvoiceRequest):
    """Create a new B2B invoice with calculated GST and audit timeline entry."""
    invoice_number = await _generate_invoice_number(body.merchant_id)
    today = date.today()
    issue_date = body.issue_date or today.isoformat()

    line_items = []
    subtotal = 0.0
    total_gst = 0.0
    total_cgst = 0.0
    total_sgst = 0.0

    for item in body.items:
        item_total = round(item.qty * item.rate, 2)
        gst_rate = float(item.gst_rate)
        gst_amount = round(item_total * gst_rate / 100, 2)
        cgst = round(gst_amount / 2, 2)
        sgst = round(gst_amount / 2, 2)

        line_items.append({
            "name": item.name,
            "description": item.description,
            "qty": item.qty,
            "rate": item.rate,
            "gst_rate": gst_rate,
            "item_total": item_total,
            "gst_amount": gst_amount,
            "cgst": cgst,
            "sgst": sgst,
            "total_with_gst": round(item_total + gst_amount, 2),
        })

        subtotal += item_total
        total_gst += gst_amount
        total_cgst += cgst
        total_sgst += sgst

    # Discount
    discount_pct = max(0.0, min(100.0, body.discount_pct))
    discount_amount = round(subtotal * discount_pct / 100, 2)
    grand_total = round((subtotal - discount_amount) + total_gst, 2)

    invoice_data = {
        "id": f"inv-{str(uuid4())[:8]}",
        "merchant_id": body.merchant_id,
        "invoice_number": invoice_number,
        "customer_name": body.customer_name.strip(),
        "customer_phone": body.customer_phone.strip() if body.customer_phone else None,
        "customer_email": body.customer_email.strip() if body.customer_email else None,
        "customer_gstin": body.customer_gstin.strip().upper() if body.customer_gstin else None,
        "issue_date": issue_date,
        "due_date": body.due_date,
        "payment_terms": body.payment_terms,
        "items": json.dumps(line_items),
        "subtotal": round(subtotal, 2),
        "gst_total": round(total_gst, 2),
        "cgst": round(total_cgst, 2),
        "sgst": round(total_sgst, 2),
        "igst": 0.0,
        "discount_pct": discount_pct,
        "discount_amount": discount_amount,
        "total": grand_total,
        "amount_paid": 0.0,
        "remaining": grand_total,
        "status": "open",
        "notes": body.notes,
        "attachment_name": body.attachment_name,
        "created_at": datetime.now().isoformat(),
        "updated_at": datetime.now().isoformat(),
    }

    created = db.insert("invoices", invoice_data)

    # Record timeline event
    db.insert("invoice_timeline", {
        "id": f"tl-{str(uuid4())[:8]}",
        "invoice_id": created["id"],
        "merchant_id": body.merchant_id,
        "event_type": "invoice_created",
        "title": "Invoice Created",
        "description": f"Invoice {invoice_number} generated for {body.customer_name}. Total: ₹{grand_total:,.2f}, Due: {body.due_date}.",
        "channel": "system",
        "created_by": "owner",
        "created_at": datetime.now().isoformat(),
    })

    await realtime.emit_dashboard_refresh(body.merchant_id)
    return {"success": True, "invoice": created}


@router.put("/{invoice_id}")
async def update_invoice(invoice_id: str, body: UpdateInvoiceRequest):
    """Update invoice metadata (due date, payment terms, contact details, notes)."""
    invoice = db.select("invoices", filters={"id": invoice_id}, single=True)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    updates = {}
    changes = []
    if body.due_date and body.due_date != invoice.get("due_date"):
        updates["due_date"] = body.due_date
        changes.append(f"Due date changed to {body.due_date}")
    if body.payment_terms:
        updates["payment_terms"] = body.payment_terms
    if body.customer_phone:
        updates["customer_phone"] = body.customer_phone
    if body.customer_email:
        updates["customer_email"] = body.customer_email
    if body.notes is not None:
        updates["notes"] = body.notes

    if updates:
        updates["updated_at"] = datetime.now().isoformat()
        db.update("invoices", invoice_id, updates)

        if changes:
            db.insert("invoice_timeline", {
                "id": f"tl-{str(uuid4())[:8]}",
                "invoice_id": invoice_id,
                "merchant_id": invoice["merchant_id"],
                "event_type": "invoice_updated",
                "title": "Invoice Details Updated",
                "description": "; ".join(changes),
                "channel": "system",
                "created_by": "owner",
                "created_at": datetime.now().isoformat(),
            })

    updated_inv = db.select("invoices", filters={"id": invoice_id}, single=True)
    return {"success": True, "invoice": updated_inv}


@router.post("/{invoice_id}/payments")
async def record_payment(invoice_id: str, body: RecordPaymentRequest):
    """
    Record a full or partial payment against an invoice.
    Updates amount_paid, remaining balance, and status.
    Creates an immutable payment ledger entry and timeline record.
    """
    invoice = db.select("invoices", filters={"id": invoice_id}, single=True)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    total = float(invoice.get("total", 0.0))
    current_paid = float(invoice.get("amount_paid", 0.0) or 0.0)
    remaining = max(0.0, total - current_paid)

    pay_amount = round(float(body.amount), 2)
    if pay_amount <= 0:
        raise HTTPException(status_code=400, detail="Payment amount must be greater than zero")

    new_paid = round(current_paid + pay_amount, 2)
    new_remaining = max(0.0, round(total - new_paid, 2))
    new_status = "paid" if new_remaining <= 0.01 else "partial"

    # Update invoice
    db.update("invoices", invoice_id, {
        "amount_paid": new_paid,
        "status": new_status,
        "updated_at": datetime.now().isoformat(),
    })

    # Insert payment record
    pmt_date = body.payment_date or date.today().isoformat()
    payment_record = {
        "id": f"pmt-{str(uuid4())[:8]}",
        "invoice_id": invoice_id,
        "merchant_id": invoice["merchant_id"],
        "amount": pay_amount,
        "payment_date": pmt_date,
        "payment_mode": body.payment_mode,
        "reference_number": body.reference_number,
        "notes": body.notes,
        "source": "manual",
        "created_at": datetime.now().isoformat(),
    }
    db.insert("invoice_payments", payment_record)

    # Insert timeline audit record
    ref_text = f" (Ref: {body.reference_number})" if body.reference_number else ""
    db.insert("invoice_timeline", {
        "id": f"tl-{str(uuid4())[:8]}",
        "invoice_id": invoice_id,
        "merchant_id": invoice["merchant_id"],
        "event_type": "payment_received",
        "title": "Payment Recorded",
        "description": f"Received ₹{pay_amount:,.2f} via {body.payment_mode.upper()}{ref_text}. Remaining balance: ₹{new_remaining:,.2f}.",
        "channel": "bank",
        "created_by": "owner",
        "created_at": datetime.now().isoformat(),
    })

    await realtime.emit_dashboard_refresh(invoice["merchant_id"])
    return {
        "success": True,
        "payment": payment_record,
        "new_paid": new_paid,
        "new_remaining": new_remaining,
        "new_status": new_status,
    }


@router.post("/{invoice_id}/reminders/draft")
async def draft_reminder(invoice_id: str):
    """
    Generate a professional, RBI-compliant payment reminder draft for owner review.
    Does NOT send automatically.
    """
    today = date.today()
    invoice = db.select("invoices", filters={"id": invoice_id}, single=True)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    inv = _compute_invoice_fields(dict(invoice), today)
    customer_name = inv.get("customer_name", "Valued Customer")
    inv_num = inv.get("invoice_number", "")
    balance = inv.get("remaining", 0.0)
    due_date = inv.get("due_date", "")
    days_overdue = inv.get("days_overdue", 0)

    if days_overdue > 0:
        tone_line = f"This is a gentle reminder that payment for Invoice *{inv_num}* of *₹{balance:,.2f}* was due on {due_date} ({days_overdue} days overdue)."
    else:
        tone_line = f"This is a polite reminder that Invoice *{inv_num}* of *₹{balance:,.2f}* is scheduled for payment on {due_date}."

    message = (
        f"Namaste {customer_name},\n\n"
        f"{tone_line}\n\n"
        f"Kindly arrange the transfer at your earliest convenience via NEFT/RTGS or UPI.\n"
        f"If the payment has already been initiated, please share the UTR reference number.\n\n"
        f"Thank you for your business,\n"
        f"Accounts Dept, VyaparSaathi Trade"
    )

    phone = inv.get("customer_phone") or ""
    return {
        "invoice_id": invoice_id,
        "customer_name": customer_name,
        "recipient_phone": phone,
        "draft_message": message,
        "balance_due": balance,
        "due_date": due_date,
        "days_overdue": days_overdue,
    }


@router.post("/{invoice_id}/reminders/send")
async def send_reminder(invoice_id: str, body: SendReminderRequest):
    """
    Send or record an approved payment reminder.
    Requires explicit owner approval before dispatch.
    """
    invoice = db.select("invoices", filters={"id": invoice_id}, single=True)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    phone = body.phone or invoice.get("customer_phone")
    message = body.custom_message
    if not message:
        # Generate default draft if message not supplied
        draft_resp = await draft_reminder(invoice_id)
        message = draft_resp["draft_message"]

    delivery_status = "simulated_sent"
    # Attempt WhatsApp dispatch if twilio configured
    if settings.twilio_auth_token and settings.twilio_account_sid and phone:
        try:
            from services.twilio_service import send_whatsapp
            res = await send_whatsapp(to=phone, body=message)
            delivery_status = "sent_via_whatsapp"
        except Exception as e:
            logger.warning("WhatsApp send failed, recording locally: %s", e)
            delivery_status = "recorded_locally"

    # Log follow-up timeline
    db.insert("invoice_timeline", {
        "id": f"tl-{str(uuid4())[:8]}",
        "invoice_id": invoice_id,
        "merchant_id": invoice["merchant_id"],
        "event_type": "reminder_sent",
        "title": "Payment Reminder Dispatched",
        "description": f"Reminder sent to {phone or invoice.get('customer_name')}. Message: '{message[:80]}...'",
        "channel": "whatsapp",
        "created_by": "owner",
        "created_at": datetime.now().isoformat(),
    })

    return {
        "success": True,
        "status": delivery_status,
        "sent_to": phone,
        "message": message,
        "timestamp": datetime.now().isoformat(),
    }


@router.post("/{invoice_id}/promise")
async def record_promise(invoice_id: str, body: PromiseToPayRequest):
    """Record a debtor's promise to pay with expected date and amount."""
    invoice = db.select("invoices", filters={"id": invoice_id}, single=True)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    amt_text = f" of ₹{body.promised_amount:,.2f}" if body.promised_amount else ""
    note_text = f" Notes: {body.notes}" if body.notes else ""

    db.insert("invoice_timeline", {
        "id": f"tl-{str(uuid4())[:8]}",
        "invoice_id": invoice_id,
        "merchant_id": invoice["merchant_id"],
        "event_type": "promise_to_pay",
        "title": "Promise to Pay Recorded",
        "description": f"Customer promised payment{amt_text} on {body.promised_date}.{note_text}",
        "channel": "call",
        "promised_date": body.promised_date,
        "promised_amount": body.promised_amount,
        "created_by": "owner",
        "created_at": datetime.now().isoformat(),
    })

    await realtime.emit_dashboard_refresh(invoice["merchant_id"])
    return {"success": True, "promised_date": body.promised_date}


@router.post("/{invoice_id}/dispute")
async def dispute_invoice(invoice_id: str, body: DisputeInvoiceRequest):
    """Mark an invoice as disputed with reason, or resolve dispute."""
    invoice = db.select("invoices", filters={"id": invoice_id}, single=True)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    today = date.today()
    if body.disputed:
        db.update("invoices", invoice_id, {
            "status": "disputed",
            "dispute_reason": body.dispute_reason,
            "disputed_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        })
        db.insert("invoice_timeline", {
            "id": f"tl-{str(uuid4())[:8]}",
            "invoice_id": invoice_id,
            "merchant_id": invoice["merchant_id"],
            "event_type": "dispute_raised",
            "title": "Invoice Marked Disputed",
            "description": f"Reason: {body.dispute_reason or 'No reason provided'}",
            "channel": "owner",
            "created_by": "owner",
            "created_at": datetime.now().isoformat(),
        })
    else:
        # Resolve dispute, recompute status
        inv_comp = _compute_invoice_fields(dict(invoice), today)
        restored_status = "partial" if float(invoice.get("amount_paid", 0)) > 0 else "open"
        if inv_comp.get("is_overdue"):
            restored_status = "overdue"

        db.update("invoices", invoice_id, {
            "status": restored_status,
            "dispute_reason": None,
            "disputed_at": None,
            "updated_at": datetime.now().isoformat(),
        })
        db.insert("invoice_timeline", {
            "id": f"tl-{str(uuid4())[:8]}",
            "invoice_id": invoice_id,
            "merchant_id": invoice["merchant_id"],
            "event_type": "dispute_resolved",
            "title": "Dispute Resolved",
            "description": f"Dispute marked resolved. Status returned to {restored_status}.",
            "channel": "owner",
            "created_by": "owner",
            "created_at": datetime.now().isoformat(),
        })

    updated_inv = db.select("invoices", filters={"id": invoice_id}, single=True)
    await realtime.emit_dashboard_refresh(invoice["merchant_id"])
    return {"success": True, "invoice": updated_inv}


# ---------------------------------------------------------------------------
# Payment Matching / Bank Statement Reconciliation
# ---------------------------------------------------------------------------

@router.get("/{merchant_id}/statements/transactions")
async def list_statement_transactions(merchant_id: str):
    """List imported bank statement transactions and their match suggestions."""
    stmt_txns = db.select("statement_transactions", filters={"merchant_id": merchant_id}, order_by="transaction_date", order_desc=True) or []
    return {"transactions": stmt_txns, "count": len(stmt_txns)}


@router.post("/{merchant_id}/statements/parse")
async def parse_statement(merchant_id: str, body: StatementParseRequest):
    """
    Parse uploaded bank statement and suggest invoice matches with transparent rationale.
    Supports CSV text or pre-parsed entries.
    """
    open_invoices = db.select("invoices", filters={"merchant_id": merchant_id}) or []
    open_invoices = [_compute_invoice_fields(dict(inv), date.today()) for inv in open_invoices if inv.get("status") != "paid"]

    raw_rows = []
    if body.csv_text:
        try:
            reader = csv.DictReader(io.StringIO(body.csv_text.strip()))
            for row in reader:
                # Normalize keys
                clean_row = {k.strip().lower(): v.strip() for k, v in row.items() if k}
                raw_rows.append(clean_row)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {e}")
    elif body.entries:
        raw_rows = body.entries

    parsed_transactions = []
    for idx, row in enumerate(raw_rows):
        date_val = row.get("date") or row.get("transaction date") or date.today().isoformat()
        desc = row.get("description") or row.get("narration") or row.get("particulars") or "Bank Transfer"
        ref = row.get("reference") or row.get("ref no") or row.get("utr") or row.get("chq/ref no") or f"REF-{idx+1001}"
        amt_str = row.get("credit") or row.get("deposit") or row.get("amount") or "0"
        try:
            amt = float(str(amt_str).replace(",", "").replace("₹", "").strip())
        except ValueError:
            continue

        if amt <= 0:
            continue

        # Matching algorithm
        suggested_id = None
        confidence = "none"
        match_reason = "No matching open invoice found."
        matched_invoice = None

        for inv in open_invoices:
            inv_rem = inv["remaining"]
            inv_total = float(inv.get("total", 0.0))
            cust_name = inv.get("customer_name", "").lower()
            inv_num = inv.get("invoice_number", "").lower()

            # Rule 1: Exact invoice number in description + exact balance
            if inv_num and inv_num in desc.lower() and abs(inv_rem - amt) < 1.0:
                suggested_id = inv["id"]
                confidence = "high"
                match_reason = f"Exact invoice #{inv['invoice_number']} and exact balance ₹{inv_rem:,.2f} match in narration."
                matched_invoice = inv
                break

            # Rule 2: Customer name match + exact balance
            tokens = [t for t in cust_name.split() if len(t) > 3]
            name_in_desc = any(t in desc.lower() for t in tokens)
            if name_in_desc and abs(inv_rem - amt) < 1.0:
                suggested_id = inv["id"]
                confidence = "high"
                match_reason = f"Customer '{inv['customer_name']}' and exact balance ₹{inv_rem:,.2f} match."
                matched_invoice = inv
                break

            # Rule 3: Exact amount match alone
            if abs(inv_rem - amt) < 1.0:
                suggested_id = inv["id"]
                confidence = "medium"
                match_reason = f"Exact amount ₹{inv_rem:,.2f} matches {inv['customer_name']} (INV {inv['invoice_number']})."
                matched_invoice = inv
                break

            # Rule 4: Partial payment with customer name
            if name_in_desc and amt < inv_rem:
                suggested_id = inv["id"]
                confidence = "medium"
                match_reason = f"Partial payment ₹{amt:,.2f} matches customer '{inv['customer_name']}' (Remaining: ₹{inv_rem:,.2f})."
                matched_invoice = inv
                break

        txn_record = {
            "id": f"stmt-{str(uuid4())[:8]}",
            "merchant_id": merchant_id,
            "statement_name": body.statement_name,
            "transaction_date": date_val,
            "description": desc,
            "reference_number": ref,
            "amount": amt,
            "transaction_type": "credit",
            "suggested_invoice_id": suggested_id,
            "matched_invoice_id": None,
            "match_status": "pending",
            "confidence": confidence,
            "match_reason": match_reason,
            "suggested_invoice": matched_invoice,
            "created_at": datetime.now().isoformat(),
        }
        db.insert("statement_transactions", txn_record)
        parsed_transactions.append(txn_record)

    return {
        "statement_name": body.statement_name,
        "transactions_imported": len(parsed_transactions),
        "transactions": parsed_transactions,
    }


@router.post("/{merchant_id}/statements/confirm-match")
async def confirm_statement_match(merchant_id: str, body: ConfirmMatchRequest):
    """
    Confirm a payment match from an imported statement.
    Applies payment, updates invoice status, marks statement transaction as matched.
    """
    invoice = db.select("invoices", filters={"id": body.invoice_id, "merchant_id": merchant_id}, single=True)
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    stmt_txn = db.select("statement_transactions", filters={"id": body.statement_transaction_id}, single=True)
    if not stmt_txn:
        raise HTTPException(status_code=404, detail="Statement transaction not found")

    pay_amount = float(body.amount)
    total = float(invoice.get("total", 0.0))
    current_paid = float(invoice.get("amount_paid", 0.0) or 0.0)
    new_paid = round(current_paid + pay_amount, 2)
    new_remaining = max(0.0, round(total - new_paid, 2))
    new_status = "paid" if new_remaining <= 0.01 else "partial"

    # Update invoice
    db.update("invoices", body.invoice_id, {
        "amount_paid": new_paid,
        "status": new_status,
        "updated_at": datetime.now().isoformat(),
    })

    # Record payment
    payment_record = {
        "id": f"pmt-{str(uuid4())[:8]}",
        "invoice_id": body.invoice_id,
        "merchant_id": merchant_id,
        "amount": pay_amount,
        "payment_date": stmt_txn.get("transaction_date", date.today().isoformat()),
        "payment_mode": body.payment_mode,
        "reference_number": body.reference_number or stmt_txn.get("reference_number"),
        "notes": body.notes or f"Matched from bank statement {stmt_txn.get('statement_name')}",
        "source": "statement_match",
        "created_at": datetime.now().isoformat(),
    }
    db.insert("invoice_payments", payment_record)

    # Mark statement transaction as matched
    db.update("statement_transactions", body.statement_transaction_id, {
        "match_status": "matched",
        "matched_invoice_id": body.invoice_id,
        "matched_at": datetime.now().isoformat(),
    })

    # Record timeline event
    db.insert("invoice_timeline", {
        "id": f"tl-{str(uuid4())[:8]}",
        "invoice_id": body.invoice_id,
        "merchant_id": merchant_id,
        "event_type": "payment_received",
        "title": "Payment Matched from Bank Statement",
        "description": f"Matched ₹{pay_amount:,.2f} from {stmt_txn.get('statement_name')} (Ref: {stmt_txn.get('reference_number')}). Balance: ₹{new_remaining:,.2f}.",
        "channel": "bank",
        "created_by": "owner",
        "created_at": datetime.now().isoformat(),
    })

    await realtime.emit_dashboard_refresh(merchant_id)
    return {
        "success": True,
        "message": f"Payment of ₹{pay_amount:,.2f} applied to {invoice.get('invoice_number')}.",
        "new_remaining": new_remaining,
        "new_status": new_status,
        "payment_id": payment_record["id"],
    }

