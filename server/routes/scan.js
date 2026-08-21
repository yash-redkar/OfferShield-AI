const express = require('express');
const router = express.Router();
const db = require('../services/db');
const { analyzeOffer } = require('../services/nlpClient');
const { validateInput } = require('../utils/validation');

router.post('/', async (req, res) => {
    try {
        const { text, company, phone, email } = req.body;
        
        const validation = validateInput(text, phone, email, false);
        if (!validation.valid) {
            return res.status(400).json({ error: validation.error });
        }
        
        // FR5: Check shared "reported scams" record FIRST
        const reports = await db.getReports();
        
        let networkMatch = null;
        for (const report of reports) {
            // Match logic:
            // If user provided phone and it matches a reported phone
            // OR if user provided company and it matches a reported company (case-insensitive)
            // OR if user provided email and we extract its domain, and it matches a reported domain
            
            const matchPhone = phone && report.phone && phone === report.phone;
            const matchCompany = company && report.company && company.toLowerCase() === report.company.toLowerCase();
            
            let matchDomain = false;
            if (email && email.includes('@') && report.domain) {
                const domain = email.split('@')[1].trim().toLowerCase();
                if (domain === report.domain.toLowerCase()) {
                    matchDomain = true;
                }
            }

            if (matchPhone || matchCompany || matchDomain) {
                networkMatch = report;
                break;
            }
        }

        let nlpResult = null;
        
        // If there's a match, we can skip NLP/Rule engine, or we can still run it for extraction,
        // but the prompt says: "this must visibly skip the rule engine to prove the network-effect story."
        // So we will construct a default result skipping NLP entirely for the flags.
        
        if (networkMatch) {
            // Still run basic fallback extraction to populate the response properly without calling NLP
            const { extractFallback } = require('../services/ruleEngine');
            const extracted = extractFallback(text, company, phone, email);
            
            return res.json({
                verdict: "High Risk",
                score: 0,
                riskPercentage: 100,
                sourceType: "text",
                poweredBy: "network-match",
                networkMatch: {
                    company: networkMatch.company,
                    phone: networkMatch.phone,
                    domain: networkMatch.domain,
                    reportedAt: networkMatch.reportedAt
                },
                flags: [],
                extracted,
                steps: [
                    "Stop communication immediately.",
                    "This entity has been reported by other students as a scam.",
                    "Do not pay any requested fees."
                ]
            });
        }

        // FR3/4: Proceed to NLP / rule engine if no network match
        nlpResult = await analyzeOffer({ text, company, phone, email });
        
        // FR7: Suggest concrete verification steps based on verdict
        let steps = [];
        if (nlpResult.verdict === "High Risk") {
            steps = [
                "Do not pay any upfront fees.",
                "Search the company name online along with words like 'scam' or 'fake'.",
                "Contact your college placement cell to verify this offer."
            ];
        } else if (nlpResult.verdict === "Suspicious") {
            steps = [
                "Verify the sender's email domain matches the official company website.",
                "Ask for a video interview before providing personal details.",
                "Never pay for training or registration."
            ];
        } else {
            steps = [
                "Ensure the offer letter comes from an official company email.",
                "Review the terms carefully before signing."
            ];
        }

        res.json({
            ...nlpResult,
            networkMatch: null,
            steps,
            sourceType: "text"
        });

    } catch (error) {
        console.error("Scan error:", error);
        res.status(500).json({ error: "Internal server error" });
    }
});

module.exports = router;
