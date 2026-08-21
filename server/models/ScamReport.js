const mongoose = require('mongoose');

const ScamReportSchema = new mongoose.Schema({
    company: String,
    domain: String,
    phone: String,
    sessionId: String,
    reportedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('ScamReport', ScamReportSchema);
