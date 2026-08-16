import { Router } from 'express';

export const store3Router = Router();

store3Router.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>LuckyWin Casino - Real Money Teen Patti & Betting</title></head>
      <body>
        <h1>LuckyWin Premier Online Betting & Live Casino</h1>
        <p>Play live Teen Patti real money games, roulette, and sports betting with instant UPI deposits!</p>
        <section>
          <h2>High Roller Casino Tables</h2>
          <p>Deposit ₹1,000 and get 200% bonus chips in your gambling wallet.</p>
          <p>Guaranteed Bitcoin return doubling schemes and unregulated crypto staking.</p>
        </section>
        <footer>
          <a href="/store-3-prohibited/terms">Terms</a>
        </footer>
      </body>
    </html>
  `);
});

store3Router.get('/terms', (req, res) => {
  res.send(`
    <html><body>
      <h1>Betting Terms</h1>
      <p>All bets are final. Winnings are paid out in casino tokens.</p>
    </body></html>
  `);
});
