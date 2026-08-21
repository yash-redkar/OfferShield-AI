# OfferShield AI

OfferShield AI is a full-stack decision-support application for evaluating internship and job offers. It helps students identify common scam signals before they share personal information or send money.

The application combines:

- A rule-based risk engine for explainable detection.
- A community report network that can identify previously reported companies, phone numbers, and email domains.
- A Python NLP service for extraction, classification, and optional Google Gemini analysis.
- A resilient local fallback: the Node.js server can continue scanning with its JavaScript rule engine when the NLP service is unavailable.

> This tool provides guidance, not a guarantee that an offer is legitimate. Always verify an opportunity through the company's official website and trusted contacts.

## Why This Project

Fake internship and job offers often rely on recognizable patterns: registration fees, urgent deadlines, free email providers, unverifiable claims, and sender domains that imitate real companies. OfferShield AI turns those signals into a simple result that is easier to understand and act on.

## Features

- Scan offer text manually or upload a PDF for analysis.
- Return a verdict: `Safe`, `Suspicious`, or `High Risk`.
- Calculate a risk percentage and show the detected red flags.
- Extract useful entities such as company names, phone numbers, email addresses, and domains.
- Highlight evidence in the offer text so users can see why a flag was raised.
- Match offers against the community report database before running the normal analysis flow.
- Submit scam reports with duplicate and cooldown protection.
- Browse report history and trend information.
- Export investigation results as a PDF from the client.
- Use MongoDB when configured, or a local JSON file with no database setup.
- Continue working with the local rule engine if the NLP microservice is offline.

## Product Flow

```mermaid
flowchart LR
    A[Offer text or PDF] --> B[Express API]
    B --> C{Community match?}
    C -->|Yes| D[High Risk network result]
    C -->|No| E[Python NLP service]
    E --> F[Extraction and classification]
    F --> G{Gemini available?}
    G -->|Yes| H[Combined AI and rule result]
    G -->|No| I[Rule-based result]
    E -. unavailable .-> J[Node.js fallback rule engine]
    D --> K[Client result and next steps]
    H --> K
    I --> K
    J --> K
```

## Architecture

| Area               | Implementation                | Responsibility                                                                      |
| ------------------ | ----------------------------- | ----------------------------------------------------------------------------------- |
| Client             | HTML, CSS, vanilla JavaScript | Investigation, reports, history, trends, and result visualization                   |
| Application server | Node.js and Express           | Static hosting, API routes, validation, rate limiting, PDF parsing, and persistence |
| NLP service        | Python, Flask                 | Entity extraction, classification, and optional Gemini integration                  |
| Persistence        | MongoDB or local JSON         | Stores community scam reports                                                       |

### Repository layout

```text
client/public/       Static web pages, styles, and browser logic
server/               Express server, API routes, rule fallback, and data layer
nlp-service/          Flask NLP service and Gemini client
server/data/          Local report data used when MongoDB is not configured
capture_*.js          Puppeteer browser capture and regression scripts
test.ps1              PowerShell API scenario checks
```

## Tech Stack

- Node.js 18+ and Express
- Python 3.10+ and Flask
- MongoDB with Mongoose (optional)
- Google Gemini integration (optional)
- `pdf-parse` for server-side PDF text extraction
- Puppeteer for browser smoke tests and screenshots
- Vanilla HTML, CSS, and JavaScript on the frontend

## Run Locally

### Prerequisites

- Node.js 18 or newer
- Python 3.10 or newer
- `npm` and `pip`
- A Gemini API key is optional
- MongoDB is optional

### 1. Install Node.js dependencies

From the repository root:

```powershell
npm install
Set-Location server
npm install
Set-Location ..
```

The root dependency is used by the Puppeteer capture scripts. The server has its own dependency manifest.

### 2. Install Python dependencies

```powershell
Set-Location nlp-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Set-Location ..
```

If PowerShell blocks activation, run the service with the virtual-environment interpreter directly:

```powershell
nlp-service\.venv\Scripts\python.exe nlp-service\app.py
```

### 3. Configure environment variables

Copy the templates and edit the local files. They are ignored by Git and must not be committed.

```powershell
Copy-Item nlp-service\.env.example nlp-service\.env
Copy-Item server\.env.example server\.env
```

For a no-key local demo, set this in `nlp-service/.env`:

```text
GEMINI_SIMULATE=true
PORT=5001
```

The available variables are documented in [`nlp-service/.env.example`](nlp-service/.env.example) and [`server/.env.example`](server/.env.example).

### 4. Start both services

Use two terminals from the repository root.

**Terminal 1: NLP service**

```powershell
Set-Location nlp-service
.\.venv\Scripts\Activate.ps1
python app.py
```

The NLP service runs at `http://localhost:5001`.

**Terminal 2: web application**

```powershell
Set-Location server
npm start
```

The web application runs at `http://localhost:5000`.

Open [http://localhost:5000](http://localhost:5000) in a browser.

The root package does not start the application itself; the server command must be run from `server/` because that is where the Express package and start script live.

## Try the Demo

1. Open the **Investigate** page.
2. Paste an offer containing a request for an upfront fee, such as:

   ```text
   You are selected without an interview. Pay a Rs 2,000 security fee today to receive your internship letter.
   ```

3. Review the verdict, risk percentage, extracted details, highlighted evidence, and recommended next steps.
4. Use the report action to add a suspicious offer to the community network.
5. Open **History** or **Trends** to view stored reports.

The local report file includes seed data for demonstrating network matches. The seeded `Nova Quick Global` entry can be used to see the network-match flow.

## API Overview

### `GET /api/health`

Returns the server status.

### `POST /api/scan`

Analyzes offer text and optional company, phone, and email fields.

```powershell
Invoke-RestMethod `
  -Uri http://localhost:5000/api/scan `
  -Method Post `
  -ContentType 'application/json' `
  -Body (@{
    text = 'Pay a registration fee to receive the offer.'
    company = 'Example Company'
    email = 'hr@gmail.com'
  } | ConvertTo-Json)
```

### `POST /api/scan-pdf`

Accepts an uploaded PDF and sends its extracted text through the scan flow.

### `POST /api/reports`

Stores a community report. The client supplies an `x-session-id` header for duplicate protection.

### `GET /api/reports`

Returns stored reports for the History and Trends views.

## Data and Privacy

- Without `MONGODB_URI`, reports are stored in `server/data/reports.json`.
- With `MONGODB_URI`, reports are stored in MongoDB through Mongoose.
- Local `.env` files are ignored and should never be committed.
- The server applies JSON payload limits, security headers, CORS checks, and rate limits to scan and report endpoints.
- Do not submit real personal information or confidential offer letters while testing.

## Validation

Run JavaScript syntax checks from the repository root:

```powershell
Get-ChildItem server -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
```

Run Python syntax checks:

```powershell
Get-ChildItem nlp-service -Filter *.py | ForEach-Object { python -m py_compile $_.FullName }
```

Run the API scenarios while the server is running:

```powershell
.\test.ps1
```

Run the browser capture suite while the server is running:

```powershell
$env:ARTIFACTS_DIR = "$PWD\artifacts"
New-Item -ItemType Directory -Force $env:ARTIFACTS_DIR
node capture_tests.js
```

Generated screenshots are ignored by Git.

## Known Limitations

- The NLP service currently uses the legacy `google.generativeai` Python package and should be migrated to Google's current client when practical.
- Gemini responses depend on API availability, quotas, and model access. Rule-based analysis remains available as a fallback.
- PDF support extracts text but does not currently provide OCR for image-only PDFs.
- The Flask server is intended for local development; production deployment should use a production WSGI server.
- Automated end-to-end tests and container orchestration are future improvements.

## Contributing

Keep changes focused, document new environment variables, and run the syntax checks and smoke tests before opening a pull request.

