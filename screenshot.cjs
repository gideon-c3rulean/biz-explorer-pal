const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto('http://localhost:8080/', { waitUntil: 'networkidle' });
  await page.screenshot({ path: '/mnt/documents/utopia-homepage-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 428, height: 900 });
  await page.goto('http://localhost:8080/', { waitUntil: 'networkidle' });
  await page.screenshot({ path: '/mnt/documents/utopia-homepage-mobile.png', fullPage: true });
  await browser.close();
  console.log('screenshots saved');
})();
