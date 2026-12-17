"""Deterministic calculations and turn order for the pitch debate."""
from decimal import Decimal, InvalidOperation, ROUND_CEILING, localcontext
from html import unescape
import json
import re
from urllib.parse import quote

ROLES = ("customer", "builder", "developer")
TOTAL_TURNS = 6
MAX_ATTEMPTS = 8
DEADLINE_SECONDS = 480
PERSONAS = {
    "customer": "Maya, a skeptical first customer. Focus on who would switch, what they use now, and the cost of switching.",
    "builder": "Leah, a practical operator. Focus on what can ship first, unit economics, and the cheapest test.",
    "developer": "Arjun, a careful engineer. Focus on technical feasibility, failure cases, and measurable reliability.",
}
AMOUNTS = ("price", "variable_cost", "monthly_fixed_cost", "target_buyers", "units_per_buyer")
CURRENCIES = ("INR", "USD", "EUR", "GBP")


def assumptions_and_checks(raw):
    if not isinstance(raw, dict) or raw.get("currency") not in CURRENCIES:
        raise ValueError("Choose a supported currency.")
    amounts = {}
    for field in AMOUNTS:
        amount = raw.get(field)
        if amount in (None, ""):
            continue
        if not isinstance(amount, str) or not re.fullmatch(r"[0-9]{1,12}(?:\.[0-9]{1,4})?", amount):
            raise ValueError("Use nonnegative numbers with up to four decimal places.")
        try:
            amounts[field] = Decimal(amount)
        except InvalidOperation:
            raise ValueError("Use valid numbers for the business assumptions.") from None
        if field == "target_buyers" and amounts[field] != amounts[field].to_integral_value():
            raise ValueError("Use a whole number for target buyers.")

    def has(*fields):
        return all(field in amounts for field in fields)

    with localcontext() as context:
        context.prec = 60
        checks = {}
        if has("price", "variable_cost"):
            price = amounts["price"]
            contribution = price - amounts["variable_cost"]
            checks["contribution"] = str(contribution)
            if price > 0:
                checks["margin_percent"] = str((100 * contribution / price).quantize(Decimal("0.01")))
            if has("monthly_fixed_cost"):
                checks["break_even"] = (
                    str((amounts["monthly_fixed_cost"] / contribution).to_integral_value(rounding=ROUND_CEILING))
                    if contribution > 0 else None
                )
        if has("target_buyers", "units_per_buyer", "price"):
            checks["annual_market"] = str(amounts["target_buyers"] * amounts["units_per_buyer"] * amounts["price"])
    return {"currency": raw["currency"], **{k: str(v) for k, v in amounts.items()}}, checks


def article_results(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get("pages"), list):
        raise ValueError("Wikipedia returned an unreadable search response.")
    results = []
    for page in payload["pages"][:3]:
        if not isinstance(page, dict):
            continue
        key, title, excerpt = (page.get(k) for k in ("key", "title", "excerpt"))
        if not all(isinstance(x, str) for x in (key, title, excerpt)) or not key or len(key) > 300:
            continue
        results.append({
            "title": title[:120],
            "excerpt": " ".join(unescape(re.sub(r"<[^>]*>", "", excerpt)).split())[:220],
            "url": "https://en.wikipedia.org/wiki/" + quote(key, safe=""),
        })
    return results


def next_turn(turns):
    count = len(turns)
    if count < 3:
        return "opening", ROLES[count], None
    if count < 5:
        order = sorted(turns[:3], key=lambda turn: turn["score"])
        low, high = order[0]["role"], order[-1]["role"]
        return ("challenge", low, high) if count == 3 else ("reply", high, low)
    return "verdict", "chair", None


def parse_turn(raw, phase, role, target):
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError("Expected a debate response object.")
    text = data.get("text")
    if not isinstance(text, str) or not text.strip() or len(text) > 360:
        raise ValueError("Expected a brief statement.")
    turn = {"phase": phase, "role": role, "text": " ".join(text.split())}
    if target:
        turn["target"] = target
    if phase == "opening":
        score = data.get("score")
        if type(score) is not int or not 1 <= score <= 5:
            raise ValueError("Expected a rating from 1 to 5.")
        turn["score"] = score
    if phase == "verdict":
        decision, next_test = data.get("decision"), data.get("next_test")
        if decision not in ("pilot", "validate", "revise"):
            raise ValueError("Expected a valid verdict.")
        if not isinstance(next_test, str) or not next_test.strip() or len(next_test) > 240:
            raise ValueError("Expected one test.")
        turn.update(decision=decision, next_test=" ".join(next_test.split()))
    return turn
