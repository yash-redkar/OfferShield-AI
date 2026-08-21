const express = require("express");
const router = express.Router();
const multer = require("multer");
const pdf = require("pdf-parse");
const db = require("../services/db");
const { analyzeOffer } = require("../services/nlpClient");
const { validateInput } = require("../utils/validation");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    // Some clients/browsers may not reliably set mimetype. Accept if mimetype looks like pdf
    // or filename ends with .pdf; server-side pdf-parse will still validate content.
    const name = (file.originalname || "").toLowerCase();
    if (
      file.mimetype === "application/pdf" ||
      name.endsWith(".pdf") ||
      file.mimetype.startsWith("application/")
    ) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only PDFs are allowed."));
    }
  },
});

router.post("/", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No PDF file uploaded." });
    }

    const data = await pdf(req.file.buffer);
    const text = data.text;

    if (!text || text.trim() === "") {
      return res
        .status(400)
        .json({
          error:
            "No extractable text found in PDF. Please paste the text manually.",
        });
    }

    const company = req.body.company || "";
    const phone = req.body.phone || "";
    const email = req.body.email || "";

    const validation = validateInput(null, phone, email, true);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    // FR5: Check shared "reported scams" record FIRST
    const reports = await db.getReports();

    let networkMatch = null;
    for (const report of reports) {
      const matchPhone = phone && report.phone && phone === report.phone;
      const matchCompany =
        company &&
        report.company &&
        company.toLowerCase() === report.company.toLowerCase();

      let matchDomain = false;
      if (email && email.includes("@") && report.domain) {
        const domain = email.split("@")[1].trim().toLowerCase();
        if (domain === report.domain.toLowerCase()) {
          matchDomain = true;
        }
      }

      if (matchPhone || matchCompany || matchDomain) {
        networkMatch = report;
        break;
      }
    }

    if (networkMatch) {
      const { extractFallback } = require("../services/ruleEngine");
      const extracted = extractFallback(text, company, phone, email);

      return res.json({
        verdict: "High Risk",
        score: 0,
        riskPercentage: 100,
        sourceType: "pdf",
        poweredBy: "network-match",
        networkMatch: {
          company: networkMatch.company,
          phone: networkMatch.phone,
          domain: networkMatch.domain,
          reportedAt: networkMatch.reportedAt,
        },
        flags: [],
        extracted,
        steps: [
          "Stop communication immediately.",
          "This entity has been reported by other students as a scam.",
          "Do not pay any requested fees.",
        ],
      });
    }

    const nlpResult = await analyzeOffer({ text, company, phone, email });

    let steps = [];
    if (nlpResult.verdict === "High Risk") {
      steps = [
        "Do not pay any upfront fees.",
        "Search the company name online along with words like 'scam' or 'fake'.",
        "Contact your college placement cell to verify this offer.",
      ];
    } else if (nlpResult.verdict === "Suspicious") {
      steps = [
        "Verify the sender's email domain matches the official company website.",
        "Ask for a video interview before providing personal details.",
        "Never pay for training or registration.",
      ];
    } else {
      steps = [
        "Ensure the offer letter comes from an official company email.",
        "Review the terms carefully before signing.",
      ];
    }

    res.json({
      ...nlpResult,
      networkMatch: null,
      steps,
      sourceType: "pdf",
    });
  } catch (error) {
    if (error.message === "Invalid file type. Only PDFs are allowed.") {
      return res.status(400).json({ error: error.message });
    }
    console.error("Scan PDF error:", error);
    res
      .status(400)
      .json({
        error:
          "Could not read this PDF file. It may be corrupted, encrypted, or unsupported. Please paste the text manually.",
      });
  }
});

module.exports = router;
