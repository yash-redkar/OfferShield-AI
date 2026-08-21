import os
import json
import google.generativeai as genai
from typing import Dict, Any

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
GEMINI_SIMULATE = os.environ.get("GEMINI_SIMULATE") in ("1", "true", "True")

if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
    # Try to auto-select a supported model at startup (prefer env override)
    SELECTED_MODEL_NAME = None
    configured_name = os.environ.get("GEMINI_MODEL")
    try:
        # genai.list_models() may return a generator/iterator
        if hasattr(genai, 'list_models'):
            models_iter = genai.list_models()
            models = list(models_iter)
            # prefer configured name if present in list
            if configured_name:
                for m in models:
                    if configured_name in str(m):
                        SELECTED_MODEL_NAME = configured_name
                        break
            if not SELECTED_MODEL_NAME:
                # pick first model that supports generateContent
                for m in models:
                    try:
                        if hasattr(m, 'supported_generation_methods') and 'generateContent' in getattr(m, 'supported_generation_methods'):
                            SELECTED_MODEL_NAME = getattr(m, 'name', None) or str(m)
                            break
                    except Exception:
                        continue
    except Exception:
        SELECTED_MODEL_NAME = configured_name or os.environ.get("GEMINI_MODEL")

    # Fallback to configured name or a sane default
    if not SELECTED_MODEL_NAME:
        SELECTED_MODEL_NAME = configured_name or os.environ.get("GEMINI_MODEL") or "models/gemini-3.5-flash"

    try:
        model = genai.GenerativeModel(SELECTED_MODEL_NAME)
        print(f"Gemini selected model: {SELECTED_MODEL_NAME}")
    except Exception as e:
        print(f"Failed to instantiate model {SELECTED_MODEL_NAME}: {e}")
        model = None


def analyze_with_gemini(text: str) -> Dict[str, Any]:
    """Call Gemini to analyze the offer. Returns a dict with keys:
    verdict, confidence, flags (list), explanation, recommendation
    If no GEMINI_API_KEY is present, returns a simulated response when GEMINI_SIMULATE is enabled.
    """
    if not GEMINI_API_KEY:
        if GEMINI_SIMULATE:
            # Return a realistic mock response for UI testing
            return {
                "verdict": "High Risk",
                "confidence": 87,
                "flags": [
                    {"category": "payment", "label": "Upfront Payment Requested", "detail": "Requests ₹2,000 as a registration fee."},
                    {"category": "urgency", "label": "Artificial Urgency", "detail": "Asks to respond within 2 hours."},
                    {"category": "no_interview", "label": "No Interview Required", "detail": "No interview or selection process mentioned."},
                    {"category": "free_email_provider", "label": "Free Email Provider", "detail": "Sender uses Gmail (gmail.com)."}
                ],
                "explanation": "The offer requests an upfront fee and creates a strong sense of urgency, which are common scam signals. It also uses a free email provider and doesn't describe interview steps.",
                "recommendation": "Do not pay any fees. Verify the company via official channels and ask for a live interview. Report the offer to your placement cell."
            }
        return None

    prompt = f"""
    Analyze the following job/internship offer for signs of being a scam or fake.
    Return your analysis strictly as a JSON object matching exactly this schema:
    {{
        "verdict": "Safe" | "Suspicious" | "High Risk",
        "confidence": <integer from 0 to 100>,
        "flags": [
            {{
                "category": "<string>",
                "label": "<string>",
                "detail": "<string>"
            }}
        ],
        "explanation": "<string - short explanation of reasoning>",
        "recommendation": "<string - actionable next steps for the user>"
    }}

    Offer Text:
    {text}
    """

    # If we have an instantiated model, try it first
    tried_models = []
    if 'model' in globals() and model is not None:
        try:
            tried_models.append(SELECTED_MODEL_NAME)
            response = model.generate_content(
                prompt,
                generation_config=genai.types.GenerationConfig(
                    response_mime_type="application/json",
                ),
                request_options={"timeout": 8.0}
            )
            data = json.loads(response.text)
            if "verdict" in data and "flags" in data:
                print(f"Gemini used model: {SELECTED_MODEL_NAME}")
                return data
        except Exception as e:
            print(f"Gemini API error for model {SELECTED_MODEL_NAME}: {e}")

    # If that fails, probe a few sensible fallbacks
    candidate_models = []
    configured = os.environ.get("GEMINI_MODEL")
    if configured:
        candidate_models.append(configured)
    candidate_models.extend(["models/gemini-3.5-flash", "models/gemini-3.6-flash", "models/gemini-3.1-flash", "gemini-3.5-flash", "gemini-3.1-flash", "text-bison-001"])

    for mname in dict.fromkeys(candidate_models):
        if mname in tried_models:
            continue
        try:
            mdl = genai.GenerativeModel(mname)
            response = mdl.generate_content(
                prompt,
                generation_config=genai.types.GenerationConfig(
                    response_mime_type="application/json",
                ),
                request_options={"timeout": 8.0}
            )
            data = json.loads(response.text)
            if "verdict" in data and "flags" in data:
                print(f"Gemini used fallback model: {mname}")
                return data
        except Exception as e:
            print(f"Gemini API error for model {mname}: {e}")
            continue

    return None
