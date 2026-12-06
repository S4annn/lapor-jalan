import { getStore } from '@netlify/blobs';
import type { Config, Context } from '@netlify/functions';
import { handle, type BlobStore } from './handler.mts';

export default async (req: Request, context: Context) => {
  const store = getStore({ name: 'lapor-jalan', consistency: 'strong' }) as unknown as BlobStore;
  try {
    return await handle(req, store, { adminToken: Netlify.env.get('ADMIN_TOKEN'), ip: context.ip });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'Server sedang bermasalah, coba lagi sebentar lagi' }, { status: 500 });
  }
};

export const config: Config = { path: ['/api/reports', '/api/reports/*', '/api/photo/*', '/api/auth/*'] };
