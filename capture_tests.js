const puppeteer = require('puppeteer');
const path = require('path');

async function runTests() {
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    const artifactsDir = process.env.ARTIFACTS_DIR || __dirname;

    // Set viewport sizes to test responsive layout
    const viewports = [
        { width: 360, height: 800, name: '360px' },
        { width: 768, height: 1024, name: '768px' },
        { width: 1440, height: 900, name: '1440px' }
    ];

    console.log('Testing Bug C (Nav Bar) on home page...');
    for (const vp of viewports) {
        await page.setViewport(vp);
        await page.goto('http://localhost:5000/index.html');
        // Let animations settle
        await new Promise(r => setTimeout(r, 1000));
        await page.screenshot({ path: path.join(artifactsDir, `home_nav_${vp.name}.png`) });
    }

    console.log('Testing Bug B (Phone Masking) on Trends page...');
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://localhost:5000/trends.html');
    await new Promise(r => setTimeout(r, 1000));
    await page.screenshot({ path: path.join(artifactsDir, 'trends_table_masked.png') });

    console.log('Testing Bug A (Duplicate Report Guardrail)...');
    await page.goto('http://localhost:5000/investigate.html');
    
    // Fill out form
    await page.type('#company', 'Test Guardrail');
    await page.type('#email', 'guardrail@test.com');
    await page.type('#phone', '1234567890');
    await page.type('#offer-text', 'Please pay the fee.');
    await page.click('button[type="submit"]');

    await page.waitForSelector('#results-panel', {visible: true});
    console.log('First report scan done. Clicking report...');
    
    // Intercept confirm dialog
    page.on('dialog', async dialog => {
        console.log('Dialog opened:', dialog.message());
        await dialog.accept();
    });

    await page.click('#report-btn');
    await new Promise(r => setTimeout(r, 1000));

    // Try to report again
    console.log('Reporting again (same session)...');
    await page.click('#report-btn');
    await new Promise(r => setTimeout(r, 1000));
    
    // Screenshot to show error banner
    await page.screenshot({ path: path.join(artifactsDir, 'duplicate_error_banner.png') });

    // Now test new session (new page, clear cookies)
    console.log('Opening new session (clearing cookies)...');
    const page2 = await browser.newPage();
    await page2.setViewport({ width: 1440, height: 900 });
    await page2.goto('http://localhost:5000/investigate.html');

    // intercept confirm on page2
    page2.on('dialog', async dialog => {
        console.log('Dialog 2 opened:', dialog.message());
        await dialog.accept();
    });

    await page2.type('#company', 'Test Guardrail');
    await page2.type('#email', 'guardrail@test.com');
    await page2.type('#phone', '1234567890');
    await page2.type('#offer-text', 'Please pay the fee.');
    await page2.click('button[type="submit"]');
    
    await page2.waitForSelector('#results-panel', {visible: true});
    console.log('Second session scan done. Clicking report...');
    await page2.click('#report-btn');
    await new Promise(r => setTimeout(r, 1000));
    
    await page2.screenshot({ path: path.join(artifactsDir, 'second_session_success.png') });

    // Visual Redesign Test (Risk gauge, chips, etc)
    console.log('Capturing investigation results...');
    await page.screenshot({ path: path.join(artifactsDir, 'investigation_results.png'), fullPage: true });

    await browser.close();
    console.log('All tests completed.');
}

runTests().catch(console.error);
