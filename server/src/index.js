import { createApp } from './app.js';
import { config } from './config.js';

const app = createApp();

app.listen(config.port, () => {
  console.log(`PromoLingo poster server listening on port ${config.port}`);
  console.log(`Storage driver: ${config.storage.driver}`);
});
