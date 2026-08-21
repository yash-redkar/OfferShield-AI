const express = require("express");
const router = express.Router();
const db = require("../services/db");

router.post("/", async (req, res) => {
  try {
    const { company, phone, email, reason } = req.body;
    const sessionId = req.headers["x-session-id"];
    const reporterIp = req.ip || req.connection?.remoteAddress || "";

    let domain = "";
    if (email && email.includes("@")) {
      domain = email.split("@")[1].trim().toLowerCase();
    }

    const newReport = await db.addReport(
      {
        company: (company || "").trim(),
        phone: (phone || "").trim(),
        domain,
        reason: (reason || "").trim(),
        reporterIp,
      },
      sessionId,
    );

    res.status(201).json({
      message: "Report submitted successfully.",
      entry: newReport,
    });
  } catch (error) {
    if (error.message === "Already reported recently") {
      return res.status(409).json({ error: error.message });
    }
    console.error("Report error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/", async (req, res) => {
  try {
    const reports = await db.getReports();
    res.json({
      count: reports.length,
      reports,
    });
  } catch (error) {
    console.error("Fetch reports error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

module.exports = router;
