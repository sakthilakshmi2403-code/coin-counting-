#!/usr/bin/env python3
"""
Python Indian Rupee (INR) Temple Hundi Valuation Engine.
Computes exact Decimal totals, Indian lakh/crore currency formatting,
denomination breakdowns, and confidence/audit statistics.
"""

from decimal import Decimal, ROUND_HALF_UP
import json
import sys
from collections import defaultdict


DENOM_ORDER = ["20", "10", "5", "2", "1", "0.50"]

DENOM_LABELS = {
    "20": ("20 Rupees", "₹20", Decimal("20.00")),
    "10": ("10 Rupees", "₹10", Decimal("10.00")),
    "5": ("5 Rupees", "₹5", Decimal("5.00")),
    "2": ("2 Rupees", "₹2", Decimal("2.00")),
    "1": ("1 Rupee", "₹1", Decimal("1.00")),
    "0.50": ("50 Paise", "50p", Decimal("0.50")),
}


def format_indian_rupees(amount: Decimal) -> str:
    q = amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    negative = q < 0
    q = abs(q)
    whole_str, dec_str = f"{q:.2f}".split(".")
    if len(whole_str) > 3:
        last3 = whole_str[-3:]
        rest = whole_str[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        formatted_whole = ",".join(groups) + "," + last3
    else:
        formatted_whole = whole_str
    prefix = "-₹" if negative else "₹"
    return f"{prefix}{formatted_whole}.{dec_str}"


def summarize_hundi_tray(payload: dict) -> dict:
    coins = payload.get("coins", [])
    threshold = float(payload.get("confidenceThreshold", 0.80))

    counts = defaultdict(int)
    total_value = Decimal("0.00")
    low_conf = 0
    conf_sum = 0.0
    circ_sum = 0.0

    for c in coins:
        denom = str(c.get("denomination", "1"))
        if denom not in DENOM_LABELS:
            denom = "1"
        counts[denom] += 1
        unit_val = DENOM_LABELS[denom][2]
        total_value += unit_val

        conf = float(c.get("confidence", 0.9))
        circ = float(c.get("circularity", 0.9))
        status = str(c.get("reviewStatus", ""))
        conf_sum += conf
        circ_sum += circ

        if status == "needs_review" or (status != "human_verified" and conf < threshold):
            low_conf += 1

    breakdown = []
    for denom in DENOM_ORDER:
        cnt = counts.get(denom, 0)
        if cnt == 0:
            continue
        label, short_label, unit_val = DENOM_LABELS[denom]
        subtotal = unit_val * cnt
        share = (
            float((subtotal / total_value * Decimal("100")).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))
            if total_value > 0
            else 0.0
        )
        breakdown.append({
            "denomination": denom,
            "label": label,
            "shortLabel": short_label,
            "unitValue": float(unit_val),
            "count": cnt,
            "subtotal": float(subtotal.quantize(Decimal("0.01"))),
            "subtotalFormatted": format_indian_rupees(subtotal),
            "valueSharePct": share,
        })

    n = len(coins)
    return {
        "engine": "python3-decimal-inr",
        "totalCoins": n,
        "totalValue": float(total_value.quantize(Decimal("0.01"))),
        "totalValueFormatted": format_indian_rupees(total_value),
        "lowConfidenceCount": low_conf,
        "meanConfidence": round(conf_sum / n, 3) if n > 0 else 0.0,
        "meanCircularity": round(circ_sum / n, 3) if n > 0 else 0.0,
        "breakdown": breakdown,
    }


def main():
    raw = sys.stdin.read()
    if not raw.strip():
        print(json.dumps({"error": "Empty payload"}))
        sys.exit(1)
    payload = json.loads(raw)
    print(json.dumps(summarize_hundi_tray(payload)))


if __name__ == "__main__":
    main()
