import { createApp } from './app.js';
import { config } from './config.js';
import { log } from './services/logger.js';

const app = createApp();

app.listen(config.port, () => {
  log(`PromoLingo poster server listening on port ${config.port}`);
  log(`Storage driver: ${config.storage.driver}`);
});
