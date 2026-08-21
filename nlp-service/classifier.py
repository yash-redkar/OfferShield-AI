import re

# Placeholder for trained ML model. Currently a rule engine so it can run 
# locally and map 1:1 with the nodeJS fallback. A teammate can swap this 
# with a real ML classifier or LLM later.

PAYMENT_FLAGS = [
    "registration fee", "security fee", "security deposit", "processing fee",
    "refundable fee", "refundable deposit", "activation fee",
    r"pay rs\.?\s*\d+", r"pay inr\s*\d+", r"pay ₹\s*\d+",
    "fee to receive", "fee to get", "fee to confirm", "deposit to confirm"
]

URGENCY_FLAGS = [
    r"within \d+ hours", r"within \d+ minutes", 
    "respond immediately", "respond today", "respond now",
    "limited seats", "offer expires", "act now", "hurry", "today only"
]

CLAIM_FLAGS = [
    "without interview", "no interview required", 
    "guaranteed selection", "guaranteed placement", "guaranteed job", 
    "100% placement", "selected directly"
]

LEGIT_PROVIDERS = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "rediffmail.com", "icloud.com"]

def levenshtein(s1, s2):
    if len(s1) < len(s2):
        return levenshtein(s2, s1)
    if len(s2) == 0:
        return len(s1)
    previous_row = range(len(s2) + 1)
    for i, c1 in enumerate(s1):
        current_row = [i + 1]
        for j, c2 in enumerate(s2):
            insertions = previous_row[j + 1] + 1
            deletions = current_row[j] + 1
            substitutions = previous_row[j] + (c1 != c2)
            current_row.append(min(insertions, deletions, substitutions))
        previous_row = current_row
    return previous_row[-1]

def classify_offer(text, company="", domain=""):
    text_lower = text.lower()
    score = 0
    flags = []

    # Check payments (Weight 3)
    for flag in PAYMENT_FLAGS:
        if re.search(flag, text_lower):
            score += 3
            flags.append({
                "category": "payment", 
                "label": "Payment Required", 
                "detail": f"Matched phrase: '{flag}'. Legitimate internships do not ask for upfront fees."
            })
            break

    # Check urgency (Weight 1)
    for flag in URGENCY_FLAGS:
        if re.search(flag, text_lower):
            score += 1
            flags.append({
                "category": "urgency",
                "label": "Artificial Urgency",
                "detail": f"Matched phrase: '{flag}'. Scammers pressure you to act fast before checking facts."
            })
            break

    # Check claims (Weight 2)
    for flag in CLAIM_FLAGS:
        if re.search(flag, text_lower):
            score += 2
            flags.append({
                "category": "claim",
                "label": "Suspicious Claims",
                "detail": f"Matched phrase: '{flag}'. Real offers involve a verifiable interview process."
            })
            break
            
    # Check domain spoofing (Weight 2)
    if domain:
        domain_lower = domain.lower()
        if domain_lower not in LEGIT_PROVIDERS:
            for provider in LEGIT_PROVIDERS:
                dist = levenshtein(domain_lower, provider)
                if dist in [1, 2]:
                    score += 2
                    flags.append({
                        "category": "domain_spoof",
                        "label": "Lookalike Domain",
                        "detail": f"Matched domain: '{domain_lower}'. This is a typo-squatted domain mimicking '{provider}'."
                    })
                    break
                    
        # Check company mismatch
        if company and domain_lower not in LEGIT_PROVIDERS:
            company_stripped = re.sub(r'[^a-zA-Z0-9]', '', company.lower())
            if company_stripped and len(company_stripped) > 2:
                # Basic check if a substring of company is in domain or vice versa
                if company_stripped not in domain_lower and domain_lower.split('.')[0] not in company_stripped:
                    # They don't look related
                    score += 2
                    flags.append({
                        "category": "domain_spoof",
                        "label": "Company/Domain Mismatch",
                        "detail": f"Company '{company}' does not appear to match sender domain '{domain}'."
                    })

    # Determine verdict
    if score >= 3:
        verdict = "High Risk"
    elif score >= 1:
        verdict = "Suspicious"
    else:
        verdict = "Safe"
        
    riskPercentage = 0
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
        
    return verdict, score, flags, riskPercentage
