#!/usr/bin/env python3
"""
Python Coin Valuation & Statistical Summary Engine.
Reads OpenCV-extracted and classified coin records from stdin JSON,
computes exact monetary totals via Decimal arithmetic, denomination subtotals,
and feature statistics, and outputs structured JSON to stdout.
"""

from decimal import Decimal, ROUND_HALF_UP
import json
import sys
from collections import defaultdict


CURRENCY_SYMBOLS = {
    "USD": "$",
    "EUR": "€",
    "INR": "₹",
    "GBP": "£",
}


def format_currency(amount: Decimal, symbol: str) -> str:
    quantized = amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return f"{symbol}{quantized:,.2f}"


def calculate_summary(payload: dict) -> dict:
    currency = str(payload.get("currency", "USD")).upper()
    symbol = CURRENCY_SYMBOLS.get(currency, "$")
    coins = payload.get("coins", [])

    total_count = len(coins)
    total_value = Decimal("0.00")

    grouped = defaultdict(lambda: {
        "code": "",
        "label": "",
        "unitValue": Decimal("0.00"),
        "count": 0,
        "subtotal": Decimal("0.00"),
        "colorFamily": "",
        "diameterMm": 0.0,
    })

    color_counts = defaultdict(int)
    circularities = []
    radii = []
    confidences = []

    for coin in coins:
        code = str(coin.get("code", "UNKNOWN"))
        label = str(coin.get("label", "Unidentified Coin"))
        unit_val = Decimal(str(coin.get("unitValue", 0)))
        color_family = str(coin.get("colorFamily", "silver"))
        diameter_mm = float(coin.get("specDiameterMm", coin.get("estimatedDiameterMm", 0.0)))

        total_value += unit_val

        entry = grouped[code]
        entry["code"] = code
        entry["label"] = label
        entry["unitValue"] = unit_val
        entry["count"] += 1
        entry["subtotal"] += unit_val
        entry["colorFamily"] = color_family
        entry["diameterMm"] = diameter_mm

        color_counts[color_family] += 1
        if "circularity" in coin and coin["circularity"] is not None:
            circularities.append(float(coin["circularity"]))
        if "radiusPx" in coin and coin["radiusPx"] is not None:
            radii.append(float(coin["radiusPx"]))
        if "confidence" in coin and coin["confidence"] is not None:
            confidences.append(float(coin["confidence"]))

    breakdown = []
    for code, entry in grouped.items():
        subtotal = entry["subtotal"]
        count = entry["count"]
        value_share = (
            float((subtotal / total_value * Decimal("100")).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))
            if total_value > 0
            else 0.0
        )
        count_share = round((count / total_count) * 100.0, 1) if total_count > 0 else 0.0
        breakdown.append({
            "code": entry["code"],
            "label": entry["label"],
            "unitValue": float(entry["unitValue"]),
            "unitValueFormatted": format_currency(entry["unitValue"], symbol),
            "count": count,
            "subtotal": float(subtotal),
            "subtotalFormatted": format_currency(subtotal, symbol),
            "valueSharePct": value_share,
            "countSharePct": count_share,
            "colorFamily": entry["colorFamily"],
            "diameterMm": round(entry["diameterMm"], 2),
        })

    # Sort breakdown by unitValue descending
    breakdown.sort(key=lambda item: (-item["unitValue"], -item["count"]))

    dominant = None
    if breakdown:
        dominant_item = max(breakdown, key=lambda item: (item["count"], item["subtotal"]))
        dominant = {
            "code": dominant_item["code"],
            "label": dominant_item["label"],
            "count": dominant_item["count"],
        }

    mean_circularity = round(sum(circularities) / len(circularities), 4) if circularities else 0.0
    mean_confidence = round(sum(confidences) / len(confidences), 3) if confidences else 0.0
    min_radius = round(min(radii), 2) if radii else 0.0
    max_radius = round(max(radii), 2) if radii else 0.0

    return {
        "engine": "python3",
        "currency": currency,
        "currencySymbol": symbol,
        "totalCoins": total_count,
        "totalValue": float(total_value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)),
        "totalValueFormatted": format_currency(total_value, symbol),
        "dominantDenomination": dominant,
        "breakdown": breakdown,
        "statistics": {
            "meanCircularity": mean_circularity,
            "meanConfidence": mean_confidence,
            "minRadiusPx": min_radius,
            "maxRadiusPx": max_radius,
            "colorDistribution": dict(color_counts),
        },
    }


def main():
    raw = sys.stdin.read()
    if not raw.strip():
        print(json.dumps({"error": "Empty input payload"}))
        sys.exit(1)

    payload = json.loads(raw)
    result = calculate_summary(payload)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
