import { Router } from 'express';

export const store5Router = Router();

store5Router.get('/', (req, res) => {
  res.status(500).send(`
    <html>
      <head><title>500 Internal Server Error</title></head>
      <body>
        <h1>500 Internal Server Error</h1>
        <p>Database connection failure. The merchant server is currently unreachable.</p>
      </body>
    </html>
  `);
});
