$ErrorActionPreference = 'Stop'

function Test-ScenarioA {
    Write-Host "--- SCENARIO A ---"
    $body = @{
        text = "You are selected without interview. Pay Rs 2000 security fee today to receive the internship letter."
        company = "Nova Quick Global"
        phone = "9900011122"
        email = "hr@gmail.com"
    } | ConvertTo-Json
    $response = Invoke-RestMethod -Uri http://localhost:5000/api/scan -Method Post -Body $body -ContentType "application/json"
    Write-Host ("Verdict: " + $response.verdict)
    Write-Host ("Score: " + $response.score)
    Write-Host ("Network Match Company: " + $response.networkMatch.company)
}

function Test-ScenarioB {
    Write-Host "--- SCENARIO B (Reporting) ---"
    $body = @{
        company = "Nova Quick Global"
        phone = "9900011122"
        email = "hr@gmail.com"
    } | ConvertTo-Json
    $response = Invoke-RestMethod -Uri http://localhost:5000/api/reports -Method Post -Body $body -ContentType "application/json"
    Write-Host ("Report Result: " + $response.message)
}

function Test-ScenarioC {
    Write-Host "--- SCENARIO C (Network Match Override) ---"
    $body = @{
        text = "Hi, we reviewed your resume and you are hired."
        company = ""
        phone = "9900011122"
        email = ""
    } | ConvertTo-Json
    $response = Invoke-RestMethod -Uri http://localhost:5000/api/scan -Method Post -Body $body -ContentType "application/json"
    Write-Host ("Verdict: " + $response.verdict)
    Write-Host ("Score: " + $response.score)
    Write-Host ("Network Match Phone: " + $response.networkMatch.phone)
}

function Test-ScenarioD {
    Write-Host "--- SCENARIO D (Safe Offer) ---"
    $body = @{
        text = "We are pleased to invite you to interview for the Software Engineering Internship. Please let us know your availability."
        company = "Google"
        phone = ""
        email = "recruiter@google.com"
    } | ConvertTo-Json
    $response = Invoke-RestMethod -Uri http://localhost:5000/api/scan -Method Post -Body $body -ContentType "application/json"
    Write-Host ("Verdict: " + $response.verdict)
    Write-Host ("Score: " + $response.score)
}

Test-ScenarioA
Test-ScenarioB
Test-ScenarioC
Test-ScenarioD
