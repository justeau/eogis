'use strict';
/**
 * Startup file of the EoGIS Node.js application (in cPanel: Setup Node.js App › "Application startup file").
 * The host gives the port (Passenger does it itself); otherwise PORT, or 3000.
 *   node app.js            → http://localhost:3000
 */
const path = require('node:path');
const { createServer } = require('./server');

const port = Number(process.env.PORT) || 3000;
createServer(path.join(__dirname, 'site')).listen(port, () => {
  console.log(`EoGIS ready on port ${port}`);
});
