const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    
    await page.goto('http://localhost:5000/investigate.html');
    await page.type('#company', 'Test Report Guardrail');
    await page.type('#email', 'guardrail@test.com');
    await page.type('#phone', '9876543210');
    await page.type('#offer-text', 'Suspicious text here please pay Rs 1000 for registration');
    await page.click('button[type="submit"]');
    
    // Wait for the results panel to appear, OR the global error banner
    await Promise.race([
        page.waitForSelector('#results-panel', {visible: true}),
        page.waitForSelector('#global-error-banner', {visible: true})
    ]);
    
    const errorVisible = await page.$eval('#global-error-banner', el => el.style.display !== 'none').catch(()=>false);
    if (errorVisible) {
        console.log('Error banner shown instead of results.');
        await page.screenshot({ path: path.join(process.env.ARTIFACTS_DIR, 'investigation_error.png') });
    } else {
        console.log('Results shown.');
        await page.screenshot({ path: path.join(process.env.ARTIFACTS_DIR, 'investigation_results.png'), fullPage: true });
        
        page.on('dialog', async dialog => {
            await dialog.accept();
        });
        await page.click('#report-btn');
        await new Promise(r => setTimeout(r, 1000));
        
        await page.click('#report-btn');
        await new Promise(r => setTimeout(r, 1000));
        await page.screenshot({ path: path.join(process.env.ARTIFACTS_DIR, 'duplicate_error_banner.png') });
    }
    
    await browser.close();
})();
