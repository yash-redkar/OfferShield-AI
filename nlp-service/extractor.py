import re

FREE_EMAIL_PROVIDERS = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "rediffmail.com"}

def extract_entities(text, company, phone, email):
    # In a real system, this might use spaCy or an LLM for NER.
    # For this fallback/demo, we use simple regex and inputs.
    
    # Extract domain from email if provided
    domain = ""
    free_email_provider = False
    if email and "@" in email:
        domain = email.split("@")[1].strip().lower()
        if domain in FREE_EMAIL_PROVIDERS:
            free_email_provider = True

    # Look for amounts
    amount_mentioned = ""
    amount_match = re.search(r'(?:rs\.?|inr|₹|\$)\s*(\d+(?:,\d+)*(?:\.\d+)?)', text, re.IGNORECASE)
    if amount_match:
        amount_mentioned = amount_match.group(0)

    # Look for deadlines (simple heuristics)
    deadline_mentioned = ""
    deadline_match = re.search(r'(within \d+ hours|within \d+ minutes|today only|respond immediately)', text, re.IGNORECASE)
    if deadline_match:
        deadline_mentioned = deadline_match.group(0)

    return {
        "company": company.strip(),
        "email": email.strip(),
        "phone": phone.strip(),
        "domain": domain,
        "free_email_provider": free_email_provider,
        "amount_mentioned": amount_mentioned,
        "deadline_mentioned": deadline_mentioned
    }
