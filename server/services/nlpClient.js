const axios = require('axios');
const { extractFallback, classifyFallback } = require('./ruleEngine');

const NLP_SERVICE_URL = process.env.NLP_SERVICE_URL || 'http://localhost:5001';

const analyzeOffer = async (payload) => {
    try {
        const response = await axios.post(`${NLP_SERVICE_URL}/analyze`, payload, {
            timeout: 3000 // ~3 second timeout as required
        });
        return response.data;
    } catch (error) {
        console.warn('NLP Service unreachable or timed out, falling back to local rule engine.');
        // Fallback silently to ruleEngine.js
        const extracted = extractFallback(payload.text, payload.company, payload.phone, payload.email);
        const { verdict, score, flags, riskPercentage } = classifyFallback(payload.text, payload.company, extracted.domain);
        
        let finalScore = score;
        const finalFlags = [...flags];
        let finalRiskPercentage = riskPercentage;
        
        if (extracted.free_email_provider) {
            finalScore += 1;
            finalFlags.push({
                category: "free_email_provider",
                label: "Free Email Provider",
                detail: `Matched domain: '${extracted.domain}'. Legitimate companies typically use their own domain.`
            });
            let newRisk = 0;
            if (finalScore === 1) newRisk = 35;
            else if (finalScore === 2) newRisk = 55;
            else if (finalScore === 3) newRisk = 85;
            else if (finalScore === 4) newRisk = 95;
            else if (finalScore >= 5) newRisk = 100;
            finalRiskPercentage = newRisk;
        }
        
        let finalVerdict = "Safe";
        if (finalScore >= 3) {
            finalVerdict = "High Risk";
        } else if (finalScore >= 1) {
            finalVerdict = "Suspicious";
        }

        return {
            extracted,
            flags: finalFlags,
            score: finalScore,
            riskPercentage: finalRiskPercentage,
            verdict: finalVerdict,
            poweredBy: "rule-engine"
        };
    }
};

module.exports = {
    analyzeOffer
};
