import { handleApi } from '../../src/server/api.js';

export const onRequest = ({ request, env }) => handleApi(request, env);
