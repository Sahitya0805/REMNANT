import { respondWithToken } from './_lib/session.js';
import { fetchLiveOrders } from './_lib/swiggyOrders.js';

export const maxDuration = 60;

export const GET = (request: Request): Promise<Response> => respondWithToken(request, 'Orders request', fetchLiveOrders, true);
