// Fallback rule engine that mirrors the Python NLP classifier
const PAYMENT_FLAGS = [
    /registration fee/i, /security fee/i, /security deposit/i, /processing fee/i,
    /refundable fee/i, /refundable deposit/i, /activation fee/i,
    /pay rs\.?\s*\d+/i, /pay inr\s*\d+/i, /pay ₹\s*\d+/i,
    /fee to receive/i, /fee to get/i, /fee to confirm/i, /deposit to confirm/i
];

const URGENCY_FLAGS = [
    /within \d+ hours/i, /within \d+ minutes/i, 
    /respond immediately/i, /respond today/i, /respond now/i,
    /limited seats/i, /offer expires/i, /act now/i, /hurry/i, /today only/i
];

const CLAIM_FLAGS = [
    /without interview/i, /no interview required/i, 
    /guaranteed selection/i, /guaranteed placement/i, /guaranteed job/i, 
    /100% placement/i, /selected directly/i
];

const FREE_EMAIL_PROVIDERS = new Set(["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "rediffmail.com"]);

const extractFallback = (text, company, phone, email) => {
    let domain = "";
    let free_email_provider = false;
    
    if (email && email.includes("@")) {
        domain = email.split("@")[1].trim().toLowerCase();
        if (FREE_EMAIL_PROVIDERS.has(domain)) {
            free_email_provider = true;
        }
    }

    let amount_mentioned = "";
    const amountMatch = text.match(/(?:rs\.?|inr|₹|\$)\s*(\d+(?:,\d+)*(?:\.\d+)?)/i);
    if (amountMatch) {
        amount_mentioned = amountMatch[0];
    }

    let deadline_mentioned = "";
    const deadlineMatch = text.match(/(within \d+ hours|within \d+ minutes|today only|respond immediately)/i);
    if (deadlineMatch) {
        deadline_mentioned = deadlineMatch[0];
    }

    return {
        company: (company || "").trim(),
        email: (email || "").trim(),
        phone: (phone || "").trim(),
        domain,
        free_email_provider,
        amount_mentioned,
        deadline_mentioned
    };
};

const LEGIT_PROVIDERS = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "rediffmail.com", "icloud.com"];

function levenshtein(a, b) {
    if (a.length === 0) return b.length;
    if (b.length === 0) return a.length;
    const matrix = [];
    for (let i = 0; i <= b.length; i++) {
        matrix[i] = [i];
    }
    for (let j = 0; j <= a.length; j++) {
        matrix[0][j] = j;
    }
    for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
            if (b.charAt(i - 1) == a.charAt(j - 1)) {
                matrix[i][j] = matrix[i - 1][j - 1];
            } else {
                matrix[i][j] = Math.min(
                    matrix[i - 1][j - 1] + 1, // substitution
                    Math.min(
                        matrix[i][j - 1] + 1, // insertion
                        matrix[i - 1][j] + 1 // deletion
                    )
                );
            }
        }
    }
    return matrix[b.length][a.length];
}

const classifyFallback = (text, company = "", domain = "") => {
    let score = 0;
    const flags = [];

    // Payment flags (weight 3)
    for (const flag of PAYMENT_FLAGS) {
        const match = text.match(flag);
        if (match) {
            score += 3;
            flags.push({
                category: "payment",
                label: "Payment Required",
                detail: `Matched phrase: '${match[0]}'. Legitimate internships do not ask for upfront fees.`
            });
            break;
        }
    }

    // Urgency flags (weight 1)
    for (const flag of URGENCY_FLAGS) {
        const match = text.match(flag);
        if (match) {
            score += 1;
            flags.push({
                category: "urgency",
                label: "Artificial Urgency",
                detail: `Matched phrase: '${match[0]}'. Scammers pressure you to act fast before checking facts.`
            });
            break;
        }
    }

    // Claim flags (weight 2)
    for (const flag of CLAIM_FLAGS) {
        const match = text.match(flag);
        if (match) {
            score += 2;
            flags.push({
                category: "claim",
                label: "Suspicious Claims",
                detail: `Matched phrase: '${match[0]}'. Real offers involve a verifiable interview process.`
            });
            break;
        }
    }

    // Domain spoofing flags (weight 2)
    if (domain) {
        const domainLower = domain.toLowerCase();
        if (!LEGIT_PROVIDERS.includes(domainLower)) {
            for (const provider of LEGIT_PROVIDERS) {
                const dist = levenshtein(domainLower, provider);
                if (dist === 1 || dist === 2) {
                    score += 2;
                    flags.push({
                        category: "domain_spoof",
                        label: "Lookalike Domain",
                        detail: `Matched domain: '${domainLower}'. This is a typo-squatted domain mimicking '${provider}'.`
                    });
                    break;
                }
            }
        }

        // Company mismatch
        if (company && !LEGIT_PROVIDERS.includes(domainLower)) {
            const companyStripped = company.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (companyStripped && companyStripped.length > 2) {
                const domainPrefix = domainLower.split('.')[0];
                if (!domainLower.includes(companyStripped) && !companyStripped.includes(domainPrefix)) {
                    score += 2;
                    flags.push({
                        category: "domain_spoof",
                        label: "Company/Domain Mismatch",
                        detail: `Company '${company}' does not appear to match sender domain '${domain}'.`
                    });
                }
            }
        }
    }

    let verdict = "Safe";
    if (score >= 3) {
        verdict = "High Risk";
    } else if (score >= 1) {
        verdict = "Suspicious";
    }
    
    // Scale risk percentage to look realistic
    let riskPercentage = 0;
    if (score === 1) riskPercentage = 35;
    else if (score === 2) riskPercentage = 55;
    else if (score === 3) riskPercentage = 85;
    else if (score === 4) riskPercentage = 95;
    else if (score >= 5) riskPercentage = 100;

    return { verdict, score, flags, riskPercentage };
};

module.exports = {
    extractFallback,
    classifyFallback
};
