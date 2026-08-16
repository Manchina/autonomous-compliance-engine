import puppeteer, { Browser, Page } from 'puppeteer';

export interface BrowserPoolConfig {
  maxRequestsPerBrowser?: number;
  headless?: boolean | 'shell';
}

/**
 * Manages a singleton / pooled Chromium browser instance with auto-recycling
 * and process lifecycle management to prevent memory leaks and zombie processes.
 */
export class BrowserPool {
  private static instance: BrowserPool | null = null;
  private browser: Browser | null = null;
  private requestCount: number = 0;
  private isLaunching: boolean = false;
  private launchPromise: Promise<Browser> | null = null;
  private maxRequestsPerBrowser: number;
  private headless: boolean | 'shell';

  private constructor(config: BrowserPoolConfig = {}) {
    this.maxRequestsPerBrowser = config.maxRequestsPerBrowser || 50;
    this.headless = config.headless !== undefined ? config.headless : true;

    // Register process cleanup hooks
    this.registerExitHooks();
  }

  public static getInstance(config?: BrowserPoolConfig): BrowserPool {
    if (!BrowserPool.instance) {
      BrowserPool.instance = new BrowserPool(config);
    }
    return BrowserPool.instance;
  }

  private registerExitHooks(): void {
    const cleanup = async () => {
      await this.closeBrowser();
    };

    process.once('exit', cleanup);
    process.once('SIGINT', cleanup);
    process.once('SIGTERM', cleanup);
  }

  /**
   * Retrieves or launches the shared Chromium browser instance
   */
  public async getBrowser(): Promise<Browser> {
    // Check if current browser is alive and below threshold
    if (this.browser && this.browser.connected) {
      if (this.requestCount >= this.maxRequestsPerBrowser) {
        await this.recycleBrowser();
      } else {
        return this.browser;
      }
    }

    if (this.isLaunching && this.launchPromise) {
      return this.launchPromise;
    }

    this.isLaunching = true;
    this.launchPromise = (async () => {
      try {
        // 1. Support Remote Browserless / Cloud Browser cluster if configured
        const remoteEndpoint = process.env.BROWSER_WS_ENDPOINT;
        if (remoteEndpoint) {
          const browser = await puppeteer.connect({
            browserWSEndpoint: remoteEndpoint
          });
          this.browser = browser;
          this.requestCount = 0;
          return browser;
        }

        // 2. Detect AWS Lambda environment
        const isLambda = Boolean(
          process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT
        );

        const customExecutablePath = process.env.CHROME_EXECUTABLE_PATH;

        const defaultArgs = [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--disable-gpu',
          '--no-first-run',
          '--no-zygote',
          '--disable-notifications',
          '--disable-extensions',
          `--user-data-dir=${isLambda ? '/tmp/puppeteer-data' : ''}`
        ].filter(Boolean);

        if (isLambda) {
          defaultArgs.push('--single-process');
        }

        const browser = await puppeteer.launch({
          headless: this.headless,
          executablePath: customExecutablePath || undefined,
          args: defaultArgs
        });

        this.browser = browser;
        this.requestCount = 0;
        return browser;
      } finally {
        this.isLaunching = false;
        this.launchPromise = null;
      }
    })();

    return this.launchPromise;
  }

  /**
   * Creates an isolated new page in a fresh browser context
   */
  public async createPage(): Promise<{ page: Page; close: () => Promise<void> }> {
    const browser = await this.getBrowser();
    this.requestCount++;

    const page = await browser.newPage();

    // Default viewport for modern desktop testing
    await page.setViewport({ width: 1280, height: 800 });

    const close = async () => {
      try {
        if (!page.isClosed()) {
          await page.close();
        }
      } catch {
        // ignore close errors
      }
    };

    return { page, close };
  }

  public async recycleBrowser(): Promise<void> {
    await this.closeBrowser();
    await this.getBrowser();
  }

  public async closeBrowser(): Promise<void> {
    if (this.browser) {
      try {
        if (this.browser.connected) {
          await this.browser.close();
        }
      } catch {
        // ignore error during shutdown
      } finally {
        this.browser = null;
        this.requestCount = 0;
      }
    }
  }

  public getStats(): { isConnected: boolean; requestCount: number } {
    return {
      isConnected: this.browser ? this.browser.connected : false,
      requestCount: this.requestCount
    };
  }
}
