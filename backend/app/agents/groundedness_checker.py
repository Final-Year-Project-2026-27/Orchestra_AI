import json
import re
import google.generativeai as genai
from app.core.config import settings
from app.agents.state import AgentState

genai.configure(api_key=settings.gemini_api_key, transport="rest")
model = genai.GenerativeModel(settings.gemini_model)

MARKER = " ⚠[unverified]"


def _parse_claims(text: str) -> list[dict]:
    match = re.search(r"\{.*\}", text, re.S)  # also handles ``` fences
    if not match:
        raise ValueError("no JSON object in the checker reply")
    data = json.loads(match.group(0))
    out = []
    for item in data.get("unverified_claims", []):
        claim = str(item.get("claim", "")).strip()
        reason = str(item.get("reason", "")).strip()
        if claim:
            out.append({"claim": claim, "reason": reason or "Not supported by the verified facts."})
    return out[:15]


def groundedness_node(state: AgentState) -> AgentState:
    report = state["final_report"]
    facts = "\n".join(state["verified_facts"])

    prompt = f"""You are a groundedness-checking agent. Below are verified facts and a
final report that was supposed to be based ONLY on those facts.

Verified facts:
{facts}

Report:
{report}

Find every factual claim in the report that is NOT clearly supported by the verified facts.
For each one return:
- "claim": the sentence copied EXACTLY, character for character, from the report
- "reason": one short sentence saying why it is not supported

Do not rewrite the report. If every claim is supported, return an empty list.
Respond with ONLY valid JSON, no other text, in exactly this shape:
{{"unverified_claims": [{{"claim": "...", "reason": "..."}}]}}"""

    claims: list[dict] = []
    ok = True
    try:
        response = model.generate_content(prompt)
        claims = _parse_claims(response.text.strip())
    except Exception as e:
        print(f"[WARN] groundedness check could not complete -> {type(e).__name__}: {str(e)[:200]}", flush=True)
        ok = False

    flagged = report
    for item in claims:
        if item["claim"] in flagged:
            flagged = flagged.replace(item["claim"], item["claim"] + MARKER, 1)

    return {
        **state,
        "flagged_report": flagged,
        "has_unverified_claims": len(claims) > 0,
        "unverified_claims": claims,
        "groundedness_ok": ok,
    }