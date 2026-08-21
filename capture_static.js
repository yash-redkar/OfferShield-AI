const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
    const browser = await puppeteer.launch();
    
    // Trends page
    let page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://localhost:5000/trends.html');
    await new Promise(r => setTimeout(r, 1000));
    await page.screenshot({ path: path.join(process.env.ARTIFACTS_DIR, 'trends_table_masked.png') });
    
    // Home page nav
    page = await browser.newPage();
    const viewports = [
        { width: 360, height: 800, name: '360px' },
        { width: 768, height: 1024, name: '768px' },
        { width: 1440, height: 900, name: '1440px' }
    ];
    for (const vp of viewports) {
        await page.setViewport(vp);
        await page.goto('http://localhost:5000/index.html');
        await new Promise(r => setTimeout(r, 1000));
        await page.screenshot({ path: path.join(process.env.ARTIFACTS_DIR, `home_nav_${vp.name}.png`) });
    }
    
    // Test Bug A specific test: simulate duplicate API calls
    await browser.close();
})();
