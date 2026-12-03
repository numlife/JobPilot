import { createServices } from './container';
import { registerMessageHandlers } from './handlers';

export default defineBackground(() => {
  registerMessageHandlers(createServices());
});
