require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const db = require("./services/db");

const scanRoute = require("./routes/scan");
const scanPdfRoute = require("./routes/scanPdf");
const reportRoute = require("./routes/report");

const app = express();
const PORT = process.env.PORT || 5000;

// Security Middleware
app.use(
  helmet({
    contentSecurityPolicy: false, // Disabled for simplicity with CDN scripts (Chart.js, jsPDF)
  }),
);

// CORS Configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",")
  : ["http://localhost:5000", "http://127.0.0.1:5000"];
app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.indexOf(origin) !== -1) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
  }),
);

app.use(express.json({ limit: "100kb" })); // Basic payload limit

// Rate Limiters
const scanLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 20, // Limit each IP to 20 requests per `window`
  message: {
    error:
      "Too many scan requests from this IP, please try again after 10 minutes",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const reportLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5, // Limit each IP to 5 requests per `window`
  message: {
    error:
      "Too many report submissions from this IP, please try again after 10 minutes",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Serve static frontend files
app.use(express.static(path.join(__dirname, "../client/public")));

// API Routes
app.use("/api/scan", scanLimiter, scanRoute);
app.use("/api/scan-pdf", scanLimiter, scanPdfRoute);
app.use("/api/reports", reportLimiter, reportRoute);

app.get("/api/health", (req, res) => {
  res.json({ status: "server running" });
});

app.listen(PORT, async () => {
  await db.connect();
  console.log(`Server is running on port ${PORT}`);
});
