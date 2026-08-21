const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");

const localDataPath = path.join(__dirname, "../data/reports.json");
let useMongo = false;

const connect = async () => {
  if (process.env.MONGODB_URI) {
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      useMongo = true;
      console.log("Connected to MongoDB");
    } catch (error) {
      console.warn(
        "Failed to connect to MongoDB, falling back to local JSON.",
        error,
      );
    }
  } else {
    console.log("No MONGODB_URI set, using local JSON store for reports.");
  }
};

const getReports = async () => {
  if (useMongo) {
    const ScamReport = require("../models/ScamReport");
    return await ScamReport.find({}).lean();
  } else {
    try {
      if (!fs.existsSync(localDataPath)) {
        return [];
      }
      const data = fs.readFileSync(localDataPath, "utf8");
      return JSON.parse(data);
    } catch (error) {
      console.error("Error reading local db", error);
      return [];
    }
  }
};

const addReport = async (reportData, sessionId = null) => {
  reportData.reportedAt = new Date().toISOString();
  if (sessionId) {
    reportData.sessionId = sessionId;
  }

  // Throttling: Check if identical company/domain/phone reported in last 24h by same session
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  let duplicate = null;

  if (useMongo) {
    const ScamReport = require("../models/ScamReport");
    if (sessionId) {
      duplicate = await ScamReport.findOne({
        sessionId,
        reportedAt: { $gte: oneDayAgo },
        company: reportData.company || "",
        phone: reportData.phone || "",
        domain: reportData.domain || "",
      });
    }
    // Also check by reporter IP to prevent repeated reports from same IP
    if (!duplicate && reportData.reporterIp) {
      duplicate = await ScamReport.findOne({
        reporterIp: reportData.reporterIp,
        reportedAt: { $gte: oneDayAgo },
        company: reportData.company || "",
        phone: reportData.phone || "",
        domain: reportData.domain || "",
      });
    }
  } else {
    let reports = await getReports();
    if (sessionId) {
      duplicate = reports.find(
        (r) =>
          r.sessionId === sessionId &&
          new Date(r.reportedAt) >= oneDayAgo &&
          (r.company || "") === (reportData.company || "") &&
          (r.phone || "") === (reportData.phone || "") &&
          (r.domain || "") === (reportData.domain || ""),
      );
    }
    // Also check by reporter IP in local JSON store
    if (!duplicate && reportData.reporterIp) {
      duplicate = reports.find(
        (r) =>
          r.reporterIp === reportData.reporterIp &&
          new Date(r.reportedAt) >= oneDayAgo &&
          (r.company || "") === (reportData.company || "") &&
          (r.phone || "") === (reportData.phone || "") &&
          (r.domain || "") === (reportData.domain || ""),
      );
    }
  }

  if (duplicate) {
    throw new Error("Already reported recently");
  }

  if (useMongo) {
    const ScamReport = require("../models/ScamReport");
    const report = new ScamReport(reportData);
    await report.save();
    return report;
  } else {
    let reports = await getReports();
    reports.push(reportData);
    fs.writeFileSync(localDataPath, JSON.stringify(reports, null, 2));
    return reportData;
  }
};

module.exports = {
  connect,
  getReports,
  addReport,
};
