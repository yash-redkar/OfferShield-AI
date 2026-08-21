from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import os

load_dotenv()

from extractor import extract_entities
from classifier import classify_offer
from gemini_client import analyze_with_gemini

app = Flask(__name__)
CORS(app)

@app.route('/health', methods=['GET'])
def health():
    return jsonify({"status": "healthy"}), 200

@app.route('/analyze', methods=['POST'])
def analyze():
    data = request.json
    text = data.get('text', '')
    company = data.get('company', '')
    phone = data.get('phone', '')
    email = data.get('email', '')

    extracted = extract_entities(text, company, phone, email)
    domain = extracted.get('domain', '')
    verdict, score, flags, riskPercentage = classify_offer(text, company, domain)

    if extracted.get("free_email_provider"):
        score += 1
        flags.append({
            "category": "free_email_provider",
            "label": "Free Email Provider",
            "detail": f"Matched domain: '{domain}'. Legitimate companies typically use their own domain."
        })
        if score >= 3:
            verdict = "High Risk"
        elif score >= 1 and verdict == "Safe":
            verdict = "Suspicious"
        if score == 1:
            riskPercentage = 35
        elif score == 2:
            riskPercentage = 55
        elif score == 3:
            riskPercentage = 85
        elif score == 4:
            riskPercentage = 95
        elif score >= 5:
            riskPercentage = 100

    poweredBy = "rule-engine"
    explanation = ''
    recommendation = ''
    
    # Try Gemini Integration
    gemini_result = analyze_with_gemini(text)
    if gemini_result:
        poweredBy = "rule-engine+gemini"
        # Merge flags
        gemini_flags = gemini_result.get("flags", [])
        for f in gemini_flags:
            # Add a prefix to show it's from AI context
            f["category"] = f.get("category", "ai_insight")
            flags.append(f)
            
        # Merge verdict (use highest severity)
        severity = {"Safe": 0, "Suspicious": 1, "High Risk": 2}
        gem_verdict = gemini_result.get("verdict", "Safe")
        if severity.get(gem_verdict, 0) > severity.get(verdict, 0):
            verdict = gem_verdict
            # Bump riskPercentage minimally if Gemini overrides to a higher severity
            if verdict == "High Risk" and riskPercentage < 60:
                riskPercentage = max(60, gemini_result.get("confidence", 70))
            elif verdict == "Suspicious" and riskPercentage < 30:
                riskPercentage = max(30, gemini_result.get("confidence", 40))
        # Pull explanation/recommendation if provided by Gemini
        explanation = gemini_result.get('explanation', '') or explanation
        recommendation = gemini_result.get('recommendation', '') or recommendation
    else:
        # If Gemini unavailable, synthesize a concise explanation from rule-engine flags
        if flags:
            explanation = ' '.join([f"{f.get('label')}: {f.get('detail')}" for f in flags if f.get('detail')])
        if not explanation:
            explanation = ''
        if not recommendation and steps:
            recommendation = ' '.join(steps)
    return jsonify({
        "extracted": extracted,
        "flags": flags,
        "score": score,
        "riskPercentage": riskPercentage,
        "verdict": verdict,
        "poweredBy": poweredBy
        ,"explanation": explanation,
        "recommendation": recommendation
    })

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5001)
