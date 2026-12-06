import { headless, theme } from './fixture-adapters.mjs';
import { registerPreviewContract } from './preview-contract.mjs';
import { registerRouteContract } from './route-contract.mjs';

registerRouteContract({ theme, headless });
registerPreviewContract({ theme, headless });
