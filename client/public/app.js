function getCookie(name) {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop().split(";").shift();
  return null;
}

function getSessionId() {
  let sessionId = getCookie("x-session-id");
  if (!sessionId) {
    sessionId = crypto.randomUUID
      ? crypto.randomUUID()
      : Math.random().toString(36).substring(2, 15);
    document.cookie = `x-session-id=${sessionId}; max-age=86400; path=/`;
  }
  return sessionId;
}

function showGlobalError(message) {
  const banner = document.getElementById("global-error-banner");
  if (banner) {
    banner.innerText = message;
    banner.style.display = "block";
    setTimeout(() => {
      banner.style.display = "none";
    }, 5000);
  } else {
    alert(message);
  }
}

function saveScanToHistory(data, company) {
  let history = JSON.parse(sessionStorage.getItem("scanHistory") || "[]");
  history.push({
    time: new Date().toLocaleString(),
    company: company || "Unknown",
    verdict: data.verdict,
    score: data.riskPercentage || 0,
    data: data,
  });
  sessionStorage.setItem("scanHistory", JSON.stringify(history));
}

document.addEventListener("DOMContentLoaded", () => {
  // Generate mock case number
  const caseIdEl = document.getElementById("case-id");
  if (caseIdEl)
    caseIdEl.innerText = Math.floor(100000 + Math.random() * 900000);

  const dateEl = document.getElementById("current-date");
  if (dateEl) {
    dateEl.innerText = new Date()
      .toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
      .toUpperCase();
  }

  const path = window.location.pathname;

  if (path === "/" || path.endsWith("index.html")) {
    initHomePage();
  } else if (path.endsWith("investigate.html")) {
    initInvestigatePage();
  } else if (path.endsWith("history.html")) {
    initHistoryPage();
  } else if (path.endsWith("trends.html")) {
    initTrendsPage();
  }

  if (window.lucide) {
    lucide.createIcons();
  }
});

function initHomePage() {
  fetch("/api/reports")
    .then((res) => res.json())
    .then((data) => {
      const list = document.getElementById("trending-list");
      list.innerHTML = "";
      if (data.reports && data.reports.length > 0) {
        // Get 3 most recent
        const recent = data.reports
          .sort((a, b) => new Date(b.reportedAt) - new Date(a.reportedAt))
          .slice(0, 3);
        recent.forEach((r) => {
          const div = document.createElement("div");
          div.className = "history-item";
          div.style.marginBottom = "1rem";
          div.style.padding = "1rem";
          div.style.backgroundColor = "var(--panel-bg)";
          div.style.border = "1px solid var(--border-color)";
          div.style.borderRadius = "4px";
          div.innerHTML = `
                        <strong>${r.company || "Unknown Company"}</strong><br>
                        <small style="color: var(--text-muted)">Reported: ${new Date(r.reportedAt).toLocaleDateString()}</small>
                    `;
          list.appendChild(div);
        });
      } else {
        list.innerHTML = "<p>No trending scams reported yet.</p>";
      }
    })
    .catch((err) => {
      console.error(err);
      document.getElementById("trending-list").innerHTML =
        "<p>Failed to load trending scams.</p>";
    });
}

function initInvestigatePage() {
  const form = document.getElementById("scan-form");
  const resultsPanel = document.getElementById("results-panel");
  const scanBtn = document.getElementById("scan-btn");
  const reportBtn = document.getElementById("report-btn");
  const resetBtn = document.getElementById("reset-btn");
  const downloadPdfBtn = document.createElement("button");
  downloadPdfBtn.className = "secondary-btn";
  downloadPdfBtn.innerText = "Download as PDF";
  downloadPdfBtn.style.marginLeft = "1rem";
  document.querySelector(".actions-section").appendChild(downloadPdfBtn);

  let currentScanData = null;
  let lastResult = null;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const company = document.getElementById("company").value;
    const phone = document.getElementById("phone").value;
    const email = document.getElementById("email").value;
    const text = document.getElementById("offer-text").value;
    const pdfInput = document.getElementById("offer-pdf");

    // Client-side validation
    if (!pdfInput.files || pdfInput.files.length === 0) {
      if (!text.trim()) {
        return showGlobalError("Please provide offer text or upload a PDF.");
      }
      if (text.length > 5000) {
        return showGlobalError(
          "Offer text exceeds 5000 characters. Please shorten it.",
        );
      }
    }
    if (phone && !/^[0-9\s\-+()]+$/.test(phone)) {
      return showGlobalError("Invalid phone number format.");
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return showGlobalError("Invalid email format.");
    }

    scanBtn.textContent = "ANALYZING...";
    scanBtn.disabled = true;

    let response;
    try {
      if (pdfInput.files && pdfInput.files.length > 0) {
        // Don't rely solely on client MIME type (browsers may omit); let server validate.
        // Still perform a filename check as a best-effort hint.
        const name = pdfInput.files[0].name || "";
        if (!name.toLowerCase().endsWith(".pdf")) {
          // allow but warn; server will reject if invalid
          console.warn(
            "Uploaded file does not have .pdf extension; server will validate type.",
          );
        }
        const formData = new FormData();
        formData.append("company", company);
        formData.append("phone", phone);
        formData.append("email", email);
        formData.append("file", pdfInput.files[0]);

        currentScanData = { company, phone, email, text: "" };
        response = await fetch("/api/scan-pdf", {
          method: "POST",
          body: formData,
        });
      } else {
        currentScanData = { company, phone, email, text };
        response = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(currentScanData),
        });
      }

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Failed to connect to the server.");
      }
      lastResult = result;
      saveScanToHistory(result, company);
      displayResults(
        result,
        result.extracted?.text || text || "Parsed from uploaded PDF.",
      );
    } catch (error) {
      console.error("Scan failed:", error);
      showGlobalError(error.message || "Failed to connect to the server.");
    } finally {
      scanBtn.textContent = "Run Audit";
      scanBtn.disabled = false;
    }
  });

  // Reporting flow: open modal with reason + confirmation to reduce accidental/malicious reports
  const reportModal = document.getElementById("report-modal");
  const reportReason = document.getElementById("report-reason");
  const reportCheck = document.getElementById("report-confirm-check");
  const reportCancel = document.getElementById("report-cancel-btn");
  const reportConfirm = document.getElementById("report-confirm-btn");

  function openReportModal() {
    reportReason.value = "";
    reportCheck.checked = false;
    reportModal.style.display = "flex";
  }
  function closeReportModal() {
    reportModal.style.display = "none";
  }

  reportBtn.addEventListener("click", () => {
    if (!currentScanData) return;

    // client-side cooldown: 60 seconds between manual reports
    const last = parseInt(
      localStorage.getItem("lastManualReportAt") || "0",
      10,
    );
    if (Date.now() - last < 60 * 1000) {
      return showGlobalError(
        "You recently submitted a report. Please wait a moment before reporting again.",
      );
    }

    openReportModal();
  });

  reportCancel.addEventListener("click", () => {
    closeReportModal();
  });

  reportConfirm.addEventListener("click", async () => {
    if (!currentScanData) return;
    const reason = (reportReason.value || "").trim();
    if (reason && (reason.length < 20 || reason.length > 500)) {
      return showGlobalError("Reason must be 20–500 characters or left empty.");
    }
    if (!reportCheck.checked)
      return showGlobalError("You must confirm the checkbox to report.");

    // mark cooldown immediately
    localStorage.setItem("lastManualReportAt", Date.now().toString());

    reportConfirm.textContent = "Reporting...";
    reportConfirm.disabled = true;

    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-session-id": getSessionId(),
        },
        body: JSON.stringify({
          company: currentScanData.company,
          phone: currentScanData.phone,
          email: currentScanData.email,
          reason,
        }),
      });

      const data = await response.json();
      if (response.ok) {
        // Visual feedback in UI
        reportBtn.textContent = "Reported";
        reportBtn.disabled = true;
        alert(
          "Report submitted successfully to the network database. Thank you.",
        );
        closeReportModal();
      } else {
        throw new Error(data.error || "Failed to report");
      }
    } catch (error) {
      console.error(error);
      showGlobalError(error.message || "Failed to report");
      localStorage.removeItem("lastManualReportAt");
    } finally {
      reportConfirm.textContent = "Confirm Report";
      reportConfirm.disabled = false;
    }
  });

  resetBtn.addEventListener("click", () => {
    resultsPanel.style.display = "none";
    form.reset();
    window.scrollTo(0, 0);
  });

  downloadPdfBtn.addEventListener("click", () => {
    if (!lastResult) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    doc.setFontSize(20);
    doc.text("OfferShield AI - Investigation Report", 10, 20);

    doc.setFontSize(12);
    doc.text(`Verdict: ${lastResult.verdict}`, 10, 35);
    doc.text(`Risk Percentage: ${lastResult.riskPercentage || 0}%`, 10, 45);

    doc.text(`Company: ${lastResult.extracted?.company || "N/A"}`, 10, 60);
    doc.text(`Email Domain: ${lastResult.extracted?.domain || "N/A"}`, 10, 70);

    if (lastResult.flags && lastResult.flags.length > 0) {
      doc.text("Flags Detected:", 10, 85);
      let y = 95;
      lastResult.flags.forEach((f, i) => {
        doc.text(`${i + 1}. [${f.category}] ${f.label}`, 10, y);
        y += 10;
      });
    } else {
      doc.text("No flags detected.", 10, 85);
    }

    doc.save("OfferShield_Report.pdf");
  });

  // Copy text button for analysis area
  const copyBtn = document.getElementById("copy-text-btn");
  if (copyBtn) {
    copyBtn.addEventListener("click", () => {
      const highlightedEl = document.getElementById("highlighted-text");
      if (!highlightedEl) return;
      const text = highlightedEl.innerText || highlightedEl.textContent || "";
      navigator.clipboard
        .writeText(text)
        .then(() => {
          copyBtn.innerText = "Copied";
          setTimeout(() => (copyBtn.innerText = "Copy Text"), 1500);
        })
        .catch(() => alert("Copy failed. Select and copy manually."));
    });
  }
}

function displayResults(data, originalText) {
  const resultsPanel = document.getElementById("results-panel");
  const banner = document.getElementById("verdict-banner");
  const title = document.getElementById("verdict-title");
  const score = document.getElementById("score-display");
  const networkBanner = document.getElementById("network-match-banner");

  banner.className = "verdict-banner";
  const riskPercentage = data.networkMatch ? 100 : data.riskPercentage || 0;

  title.innerText = `VERDICT: ${data.verdict.toUpperCase()}`;
  score.innerText = `RISK: ${riskPercentage}%`;

  if (data.verdict === "High Risk") banner.classList.add("verdict-high-risk");
  else if (data.verdict === "Suspicious")
    banner.classList.add("verdict-suspicious");
  else banner.classList.add("verdict-safe");

  // Trust Score Badge
  const existingBadge = document.getElementById("trust-badge-container");
  if (existingBadge) existingBadge.remove();
  if (data.verdict === "Safe" && riskPercentage === 0) {
    const badge = document.createElement("div");
    badge.id = "trust-badge-container";
    badge.className = "trust-badge";
    badge.innerHTML = `<span>✓</span> No prior reports found`;
    banner.appendChild(badge);
  }

  document.getElementById("source-type-display").innerText =
    data.sourceType === "pdf"
      ? "Analyzed from uploaded PDF"
      : "Analyzed from pasted text";
  document.getElementById("powered-by-display").innerText =
    `Powered By: ${data.poweredBy || "rule-engine"}`;

  if (data.networkMatch) {
    networkBanner.style.display = "block";
  } else {
    networkBanner.style.display = "none";
  }

  const ctx = document.getElementById("risk-chart").getContext("2d");
  const displayRisk = riskPercentage === 0 ? 100 : riskPercentage;
  let chartColor = "#10b981"; // Green
  if (riskPercentage > 60)
    chartColor = "#ef4444"; // Red
  else if (riskPercentage >= 30) chartColor = "#f59e0b"; // Amber

  if (window.riskChart) {
    window.riskChart.data.datasets[0].data = [
      displayRisk,
      Math.max(0, 100 - displayRisk),
    ];
    window.riskChart.data.datasets[0].backgroundColor = [chartColor, "#2c3543"];
    window.riskChart.update();
  } else {
    window.riskChart = new Chart(ctx, {
      type: "doughnut",
      data: {
        datasets: [
          {
            data: [displayRisk, Math.max(0, 100 - displayRisk)],
            backgroundColor: [chartColor, "#2c3543"],
            borderWidth: 0,
          },
        ],
      },
      options: {
        cutout: "75%",
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 500 },
        plugins: { tooltip: { enabled: false } },
        events: [],
      },
    });
  }

  const extBody = document.getElementById("extracted-body");
  extBody.innerHTML = "";
  const extKeys = [
    { key: "company", label: "Company" },
    { key: "email", label: "Email" },
    { key: "domain", label: "Domain" },
    { key: "phone", label: "Phone" },
    { key: "amount_mentioned", label: "Amount Mentioned" },
    { key: "deadline_mentioned", label: "Urgency/Deadline" },
  ];

  if (data.extracted) {
    extKeys.forEach((item) => {
      if (data.extracted[item.key]) {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td>${item.label}</td><td><strong>${data.extracted[item.key]}</strong></td>`;
        extBody.appendChild(tr);
      }
    });
  }
  if (extBody.innerHTML === "") {
    extBody.innerHTML =
      '<tr><td colspan="2">No key entities identified.</td></tr>';
  }

  const flagsList = document.getElementById("flags-list");
  flagsList.innerHTML = "";
  if (data.flags && data.flags.length > 0) {
    data.flags.forEach((flag) => {
      const li = document.createElement("li");
      const cls = flag.category ? flag.category.replace(/_/g, " ") : "";
      li.className = cls;
      const title = document.createElement("div");
      title.className = "flag-title";
      title.innerText = `${flag.label}`;
      const desc = document.createElement("div");
      desc.className = "flag-desc";
      desc.innerText = flag.detail || "";
      li.appendChild(title);
      if (flag.detail) li.appendChild(desc);
      flagsList.appendChild(li);
    });
  } else {
    flagsList.innerHTML =
      '<li class="muted-note">No specific red flags detected in text.</li>';
  }

  const stepsList = document.getElementById("steps-list");
  stepsList.innerHTML = "";
  if (data.steps && data.steps.length > 0) {
    data.steps.forEach((step) => {
      const li = document.createElement("li");
      li.innerText = step;
      stepsList.appendChild(li);
    });
  }

  // AI Explanation / Recommendation
  const aiExplanationEl = document.getElementById("ai-explanation");
  if (aiExplanationEl) {
    aiExplanationEl.innerHTML = "";
    if (data.explanation) {
      const p = document.createElement("p");
      p.style.color = "var(--text-primary)";
      p.style.marginBottom = "0.5rem";
      p.innerText = data.explanation;
      aiExplanationEl.appendChild(p);
    }
    if (data.recommendation) {
      const rec = document.createElement("div");
      rec.className = "muted-note";
      rec.innerHTML = `<strong>Recommended Action:</strong> ${data.recommendation}`;
      aiExplanationEl.appendChild(rec);
    }
    if (!data.explanation && !data.recommendation) {
      aiExplanationEl.innerHTML =
        '<p class="muted-note">No AI explanation available (fallback rule engine used).</p>';
    }
  }

  resultsPanel.style.display = "block";
  resultsPanel.scrollIntoView({ behavior: "smooth" });

  // Text Analysis: show the original/pasted text and highlight key entities
  try {
    const highlightedEl = document.getElementById("highlighted-text");
    if (highlightedEl) {
      const raw = originalText || (data.extracted && data.extracted.text) || "";
      // Escape HTML
      const esc = (s) =>
        String(s)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");

      let html = esc(raw || "(No text available)");

      // Build list of highlight terms with classes from extracted fields and flags
      const highlights = [];
      if (data.extracted) {
        if (data.extracted.amount_mentioned)
          highlights.push({
            term: String(data.extracted.amount_mentioned),
            cls: "flag-claim",
            label: "Amount",
          });
        if (data.extracted.deadline_mentioned)
          highlights.push({
            term: String(data.extracted.deadline_mentioned),
            cls: "flag-urgency",
            label: "Urgency",
          });
        if (data.extracted.email)
          highlights.push({
            term: String(data.extracted.email),
            cls: "flag-domain",
            label: "Email",
          });
        if (data.extracted.domain)
          highlights.push({
            term: String(data.extracted.domain),
            cls: "flag-domain",
            label: "Domain",
          });
        if (data.extracted.company)
          highlights.push({
            term: String(data.extracted.company),
            cls: "flag-company",
            label: "Company",
          });
        if (data.extracted.phone)
          highlights.push({
            term: String(data.extracted.phone),
            cls: "flag-phone",
            label: "Phone",
          });
      }

      if (data.flags && data.flags.length) {
        data.flags.forEach((f) => {
          if (f.detail) {
            const cls = f.category
              ? `flag-${f.category.replace(/[^a-z0-9_-]/gi, "")}`
              : "flag-ai";
            highlights.push({
              term: String(f.detail),
              cls,
              label: f.label || f.category || "Flag",
            });
          }
        });
      }

      // De-dup terms and sort by length
      const seen = new Set();
      const uniq = highlights.filter((h) => {
        if (!h.term) return false;
        const key = h.term.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      uniq.sort((a, b) => b.term.length - a.term.length);

      // Build legend
      try {
        let legend = document.getElementById("analysis-legend");
        if (!legend) {
          legend = document.createElement("div");
          legend.id = "analysis-legend";
          legend.style.display = "flex";
          legend.style.gap = "0.5rem";
          legend.style.marginBottom = "0.5rem";
          highlightedEl.parentNode.insertBefore(legend, highlightedEl);
        }
        legend.innerHTML = "";
        const legendSeen = new Set();
        uniq.forEach((h) => {
          if (!h.cls || legendSeen.has(h.cls)) return;
          legendSeen.add(h.cls);
          const span = document.createElement("span");
          span.className = `flag-highlight ${h.cls}`;
          span.innerText = h.label || h.cls.replace("flag-", "");
          legend.appendChild(span);
        });
      } catch (e) {
        // ignore
      }

      // Replace terms with marked spans including class
      uniq.forEach((h) => {
        try {
          const termEsc = esc(h.term);
          const re = new RegExp(
            termEsc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            "gi",
          );
          html = html.replace(
            re,
            (m) => `<mark class="highlight ${h.cls}">${m}</mark>`,
          );
        } catch (e) {
          // ignore regexp errors
        }
      });

      highlightedEl.innerHTML = `<div class=\"plain-text\">${html}</div>`;
    }
  } catch (e) {
    console.warn("Failed to populate highlighted text:", e);
  }

  const reportBtn = document.getElementById("report-btn");
  if (data.networkMatch) {
    reportBtn.textContent = "Already in Network DB";
    reportBtn.disabled = true;
  } else {
    reportBtn.textContent = "Report to Network DB";
    reportBtn.disabled = false;
  }
}

function initHistoryPage() {
  const historyBody = document.getElementById("history-body");
  const history = JSON.parse(sessionStorage.getItem("scanHistory") || "[]");

  if (history.length > 0) {
    historyBody.innerHTML = "";
    history.forEach((h, index) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
                <td>${h.time}</td>
                <td>${h.company}</td>
                <td>${h.verdict}</td>
                <td>${h.score}%</td>
                <td><button class="secondary-btn" onclick="alert('Stored data: ' + JSON.stringify(history[${index}].data.extracted))">View</button></td>
            `;
      historyBody.appendChild(tr);
    });
  }

  document.getElementById("export-csv-btn").addEventListener("click", () => {
    if (history.length === 0) return alert("No history to export.");
    let csv = "Time,Company,Verdict,Risk Score\n";
    history.forEach((h) => {
      csv += `"${h.time}","${h.company}","${h.verdict}","${h.score}"\n`;
    });
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "OfferShield_History.csv";
    a.click();
  });

  document.getElementById("clear-history-btn").addEventListener("click", () => {
    if (confirm("Are you sure you want to clear your session history?")) {
      sessionStorage.removeItem("scanHistory");
      window.location.reload();
    }
  });
}

function initTrendsPage() {
  fetch("/api/reports")
    .then((res) => res.json())
    .then((data) => {
      document.getElementById("total-reports").innerText = data.count || 0;
      const tbody = document.getElementById("trends-body");
      tbody.innerHTML = "";

      if (data.reports && data.reports.length > 0) {
        // sort by date desc
        data.reports.sort(
          (a, b) => new Date(b.reportedAt) - new Date(a.reportedAt),
        );
        data.reports.forEach((r) => {
          const tr = document.createElement("tr");
          // Mask phone correctly
          let maskedPhone = "N/A";
          if (r.phone) {
            const cleanPhone = r.phone.replace(/[\s-]/g, "");
            if (cleanPhone.length > 4) {
              maskedPhone = "••••" + cleanPhone.slice(-4);
            } else if (cleanPhone.length > 0) {
              const visibleCount = Math.max(
                1,
                Math.floor(cleanPhone.length / 2),
              );
              maskedPhone =
                "•".repeat(cleanPhone.length - visibleCount) +
                cleanPhone.slice(-visibleCount);
            }
          }

          // Truncate reason for table display
          const reason = r.reason
            ? r.reason.length > 60
              ? r.reason.slice(0, 57) + "..."
              : r.reason
            : "";
          // Mask reporter session id for privacy (first 6 chars)
          let reporter = "Anonymous";
          if (r.sessionId) {
            reporter = r.sessionId.slice(0, 6) + "••••";
          } else if (r.reporterIp) {
            reporter = r.reporterIp;
          }

          tr.innerHTML = `
                            <td>${new Date(r.reportedAt).toLocaleDateString()}</td>
                            <td>${r.company || "Unknown"}</td>
                            <td>${r.domain || "N/A"}</td>
                            <td>${maskedPhone}</td>
                            <td title="${r.reason || ""}">${reason}</td>
                            <td>${reporter}</td>
                        `;
          // Attach full report data for modal
          tr.dataset.report = JSON.stringify(r);
          tr.style.cursor = "pointer";
          tr.addEventListener("click", () => {
            try {
              const modal = document.getElementById("report-details-modal");
              const body = document.getElementById("report-details-body");
              const rep = JSON.parse(tr.dataset.report);
              body.innerHTML = `
                <p><strong>Company:</strong> ${rep.company || "N/A"}</p>
                <p><strong>Domain:</strong> ${rep.domain || "N/A"}</p>
                <p><strong>Phone:</strong> ${rep.phone || "N/A"}</p>
                <p><strong>Reported At:</strong> ${new Date(rep.reportedAt).toLocaleString()}</p>
                <p><strong>Reporter:</strong> ${rep.sessionId ? rep.sessionId.slice(0, 6) + "••••" : rep.reporterIp || "Anonymous"}</p>
                <p><strong>Reason:</strong></p>
                <pre style="white-space:pre-wrap; background:var(--card-bg); padding:0.75rem; border-radius:6px;">${rep.reason || ""}</pre>
              `;
              modal.style.display = "flex";
            } catch (e) {
              console.error(e);
            }
          });
          tbody.appendChild(tr);
        });
      } else {
        tbody.innerHTML = '<tr><td colspan="6">No reports found.</td></tr>';
      }
    })
    .catch((err) => {
      console.error(err);
      document.getElementById("trends-body").innerHTML =
        '<tr><td colspan="6">Failed to load data.</td></tr>';
    });

  // Modal close handler
  const closeBtn = document.getElementById("report-details-close");
  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      const modal = document.getElementById("report-details-modal");
      if (modal) modal.style.display = "none";
    });
  }
}
