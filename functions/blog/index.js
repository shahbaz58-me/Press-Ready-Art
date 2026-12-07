// Reuse the same handler for the /blog index route and /blog/:slug article routes.
export { onRequest } from './[[slug]].js';
