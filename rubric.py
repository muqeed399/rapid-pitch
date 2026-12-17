"""Pitch-prep rubric. These scores describe answers, not verified business readiness."""
from __future__ import annotations

import re

CRITERIA = [
    {"id": "customer_need", "role": "customer", "title": "First user and problem",
     "description": "Name a specific first user group and the concrete recurring problem they face.",
     "question": "What problem does your first user face?",
     "focus": "Name one narrow group and describe a specific situation where their problem occurs."},
    {"id": "builder_pilot", "role": "builder", "title": "Pilot and success check",
     "description": "Describe a bounded, feasible first test and what observable result would count as success.",
     "question": "What can you test with one user?",
     "focus": "Describe a small pilot and give an observable or numerical pass/fail measure."},
    {"id": "developer_flow", "role": "developer", "title": "Core workflow",
     "description": "Describe the input and the result for one core workflow.",
     "question": "What goes in, and what comes out?",
     "focus": "Give a sample input and its expected output."},
    {"id": "customer_alternative", "role": "customer", "title": "Alternative and reason to switch",
     "description": "Name a real current substitute or behavior and why the idea would be preferable in a specific situation.",
     "question": "What would make users switch?",
     "focus": "Identify one existing alternative and explain the concrete advantage that would make a user switch."},
    {"id": "builder_risk", "role": "builder", "title": "Failure and mitigation",
     "description": "Identify a plausible specific failure and a feasible way to prevent, detect, or contain it.",
     "question": "What would you do if it fails?",
     "focus": "Name one concrete failure and a mitigation you could put into the first pilot."},
    {"id": "developer_validation", "role": "developer", "title": "Output checks",
     "description": "Give a concrete check for an incorrect result and a clear pass condition.",
     "question": "How will you catch a wrong result?",
     "focus": "Name one check and say what result would pass."},
]

REVIEW_QUESTIONS = {
    "customer_need": "Where do product reviews fail shoppers?",
    "developer_flow": "What should one review summary show?",
    "builder_pilot": "Which product category would you test first?",
    "customer_alternative": "Why would shoppers switch to your tool?",
    "developer_validation": "How will you check each summary?",
    "builder_risk": "How will you handle fake reviews?",
}
REVIEW_FOLLOWUPS = {
    "customer_need": "Which shoppers need this most?",
    "developer_flow": "Which reviews go into one summary?",
    "builder_pilot": "What result would make that test a pass?",
    "customer_alternative": "What do those shoppers use now?",
    "developer_validation": "What would fail your summary check?",
    "builder_risk": "Which fake review would you flag first?",
}

def is_review_idea(idea):
    return bool(re.search(r"\breviews?\b", idea, re.I) and re.search(r"\b(?:products?|shopping|shoppers?|online|buyers?|buy|ratings?)\b", idea, re.I))


def question_for_idea(criterion, idea):
    return REVIEW_QUESTIONS[criterion["id"]] if is_review_idea(idea) else criterion["question"]


BY_ID = {x["id"]: x for x in CRITERIA}
HISTORY_LIMIT = 12
ATTEMPTS_PER_CRITERION = 3
ASSESSMENT_TURN_LIMIT = 6
# Conservative phrase signals for demo mode. No AI or external verification.
# Each criterion has two different facets, which cannot be inferred from answer length.
SIGNALS = {
    "customer_need": (
        r"\b(students?|shoppers?|buyers?|sellers?|parents?|drivers?|nurses?|teachers?|developers?|vendors?|patients?|managers?|staff|cafeterias?|teams?|workers?|farmers?|consumers?|users? who)\b",
        r"\b(struggle|can['’]?t|cannot|hard to|takes? (?:them )?\d+|frustrat\w*|waste\w*|miss\w*|too (?:expensive|slow|many)|confus\w*|hardships?|pain point|takes? hours|unable to|difficult to)\b"),
    "developer_flow": (
        r"\b(?:uploads?|enters?|inputs?|submits?|selects?|takes? in|receives?|captures?|scans?|reads?|paste[sd]?|accepts?)\s+(?:\S+\s+){0,3}\S+",
        r"\b(?:returns?|outputs?|shows?|displays?|produces?|responds? with|generates?|sends?)\s+(?:\S+\s+){0,3}\S+"),
    "builder_pilot": (
        r"\b(pilot|prototyp\w*|test\w*|trial|with one|one campus|start with|first version|demonstrat\w*)\b",
        r"\b(?:measure|pass if|successful if|success means|threshold|within \d+|at least \d+|fewer than \d+|under \d+|\d+\s*(?:of|out of)\s*\d+)\b|\d+\s*%"),
    "customer_alternative": (
        r"\b(instead of|currently|today they|existing|alternativ\w*|manual\w*|google|chatgpt|spreadsheet|read\w* reviews|marketplace|competitor|do it themselves)\b",
        r"\b(switch because|faster|cheaper|more accurate|more reliable|less work|less time|saves? \d+|no need to|compare\w*|traceable|with sources|without having to)\b"),
    "developer_validation": (
        r"\b(?:compare\w*|cross.check\w*|verif\w*|inspect\w*|known (?:labels?|answers?)|ground truth|hand.label\w*|reference (?:outputs?|answers?)|spot.check\w*|unit tests?|test cases?)\b",
        r"\b(?:pass(?:es)? (?:if|when)|must (?:match|equal|agree)|at least \d+|fewer than \d+|zero (?:errors?|mismatches)|no (?:errors?|mismatches)|\d+\s*(?:of|out of)\s*\d+)\b|\d+\s*%"),
    "builder_risk": (
        r"\b(fail\w*|risks?|errors?|wrong|incorrect|stale|fraud|fake|bias\w*|privacy|leak\w*|false|inaccurat\w*|outage|discriminat\w*|unreliable|duplicate\w*|loss|hallucinat\w*)\b",
        r"\b(prevent\w*|detect\w*|mitigat\w*|manually|human review|verify|cross.?check|check against|fallback|discard|flag|audit\w*|correct\w* it|limit\w*|alert\w*)\b"),
}
VAGUE = re.compile(
    r"^(?:(?:i\s+)?(?:just\s+)?(?:don['’]?t know|do not know|have no idea)|"
    r"(?:i(?:['’]m|\s+am)\s+)?not sure|no idea|idk|skip|n/?a|unknown|"
    r"not yet|haven['’]?t (?:decided|tested|checked)|it depends|everyone|anyone|all users|"
    r"we will figure it out)[.!? ]*$", re.I)


def is_vague(text):
    return not text.strip() or bool(VAGUE.fullmatch(text.strip()))


def followup_for(criterion, idea=""):
    if is_review_idea(idea):
        return REVIEW_FOLLOWUPS[criterion["id"]]
    return {
        "customer_need": "When does that problem come up?",
        "developer_flow": "Can you give one example input?",
        "builder_pilot": "What result would make that test a pass?",
        "customer_alternative": "What do those users do today?",
        "developer_validation": "What would make that check pass?",
        "builder_risk": "How would you spot the problem early?",
    }[criterion["id"]]


def result(criterion, score, reason, evidence, followup, mode):
    return {
        "criterion": criterion["id"], "score": score,
        "status": ("gap", "partial", "covered")[score],
        "reason": reason, "evidence": evidence, "followup": followup, "mode": mode,
    }


def practice(criterion, answers, idea=""):
    useful = [s.strip() for s in answers if not is_vague(s)]
    text = "\n".join(useful)
    matches = [re.search(p, text, re.I) for p in SIGNALS[criterion["id"]]]
    score = sum(m is not None for m in matches)
    detail = (
        "No clear evidence for either part in the answer.",
        "The answer touched one part but did not clearly cover both.",
        "The answer included signals for both parts; this is a rough check, not verified evidence.",
    )[score]
    evidence = " | ".join(dict.fromkeys(m.group(0) for m in matches if m))
    if not useful:
        detail = "The answer did not provide enough detail to assess this criterion."
    return result(criterion, score, detail + " " + (criterion["focus"] if score < 2 else ""),
                  evidence, followup_for(criterion, idea) if score < 2 else "", "offline")
