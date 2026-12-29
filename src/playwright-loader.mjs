import { createRequire } from 'node:module';
import { resolve } from 'node:path';

export async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch (err) {
    const pkgHint = process.env.PLAYWRIGHT_PACKAGE;
    if (pkgHint) {
      const req = createRequire(resolve(pkgHint));
      return req('playwright');
    }
    throw new Error(
      `Playwright could not be loaded (${err instanceof Error ? err.message : String(err)}). Run "npm install" or set PLAYWRIGHT_PACKAGE.`,
    );
  }
}

export async function launchBrowser(playwright) {
  const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  if (executablePath) {
    return playwright.chromium.launch({ executablePath });
  }
  const channel = process.env.PLAYWRIGHT_CHANNEL;
  if (channel) {
    return playwright.chromium.launch({ channel });
  }
  try {
    return await playwright.chromium.launch();
  } catch (err) {
    try {
      return await playwright.chromium.launch({ channel: 'chrome' });
    } catch {
      throw new Error(
        `Chromium is not available (${err instanceof Error ? err.message : String(err)}). Run "npx playwright install chromium" or set PLAYWRIGHT_EXECUTABLE_PATH.`,
      );
    }
  }
}
