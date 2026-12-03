import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { isoWeek, mondayOf, todayInZurich } from '../lib/dates';
import { FirestoreClient } from '../lib/firestore';
import { MenuplanService, NotFoundError } from '../lib/menuplanService';
import { QnipsSession } from '../lib/qnipsSession';
import { MenuplanResponse } from '../lib/types';

/**
 * GET /api/menuplan?store=KVSE, Le KLU, Emmenbrücke&menu=Mittagsmenü&lang=de-CH[&weeks=2][&menuId=…]
 *
 * Absicherung: App Service Authentication (Entra ID) auf der Function App aktivieren,
 * das SPFx-Webpart ruft über AadHttpClient auf. authLevel ist deshalb "anonymous".
 *
 * Diagnose (nur mit ALLOW_DEBUG=true): &debug=resolve  → gefundene MenuCard-ID bzw. verfügbare Namen
 *                                      &debug=raw      → Rohdaten der aktuellen Woche aus Firestore
 */

function env(name: string, fallback = ''): string {
  return process.env[name]?.trim() || fallback;
}

let service: MenuplanService | undefined;
let sessionLogger: (message: string) => void = () => undefined;

function getService(): MenuplanService {
  if (service) return service;

  const authHeader = env('QNIPS_AUTH_HEADER');
  const firebaseApiKey = env('FIREBASE_API_KEY');
  if (!authHeader && !env('QNIPS_API_KEY')) {
    throw new Error('App Setting QNIPS_AUTH_HEADER (oder QNIPS_API_KEY) fehlt');
  }
  if (!firebaseApiKey) {
    throw new Error('App Setting FIREBASE_API_KEY fehlt');
  }

  const session = new QnipsSession(
    {
      apiBase: env('QNIPS_API_BASE', 'https://apps-live-eu.qnips.com/cons/api'),
      brand: env('QNIPS_BRAND', 'svgroupch'),
      authHeader,
      apiKey: env('QNIPS_API_KEY') || undefined,
      firebaseApiKey,
      language: 'de-CH'
    },
    (message) => sessionLogger(message)
  );
  const firestore = new FirestoreClient(
    env('FIREBASE_PROJECT_ID', 'qnips-sv-group-ch'),
    env('FIRESTORE_DATABASE', '(default)'),
    () => session.getIdToken()
  );
  service = new MenuplanService(session, firestore);
  return service;
}

const cache = new Map<string, { expiresAt: number; data: MenuplanResponse }>();

function json(status: number, body: unknown, maxAgeSeconds = 0): HttpResponseInit {
  return {
    status,
    jsonBody: body,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': maxAgeSeconds > 0 ? `private, max-age=${maxAgeSeconds}` : 'no-store'
    }
  };
}

export async function menuplan(request: HttpRequest, context: InvocationContext): Promise<HttpResponseInit> {
  sessionLogger = (message) => context.log(message);

  const storeName = request.query.get('store')?.trim() || '';
  const menuName = request.query.get('menu')?.trim() || '';
  const menuId = request.query.get('menuId')?.trim() || undefined;
  const language = request.query.get('lang')?.trim() || 'de-CH';
  const weeks = Number(request.query.get('weeks') || '2') || 2;
  const debug = env('ALLOW_DEBUG').toLowerCase() === 'true' ? request.query.get('debug') : null;

  if (!/^[a-z]{2}(-[A-Za-z]{2})?$/.test(language)) {
    return json(400, { error: 'Ungültiger Parameter lang' });
  }
  if (!menuId && (!storeName || !menuName)) {
    return json(400, { error: 'Parameter store und menu (oder menuId) sind erforderlich' });
  }

  try {
    const svc = getService();

    if (debug === 'resolve') {
      return json(200, await svc.resolveMenu(storeName, menuName, language));
    }
    if (debug === 'raw') {
      const resolvedId = menuId || (await svc.resolveMenu(storeName, menuName, language)).menuId;
      const { year, week } = isoWeek(mondayOf(todayInZurich()));
      return json(200, { menuId: resolvedId, year, week, docs: await svc.loadWeekDocs(resolvedId, year, week, language) });
    }

    const cacheMinutes = Number(env('CACHE_MINUTES', '30')) || 30;
    const cacheKey = JSON.stringify([storeName.toLowerCase(), menuName.toLowerCase(), menuId, language, weeks]);
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return json(200, cached.data, 300);
    }

    const data = await svc.getMenuplan({ storeName, menuName, menuId, language, weeks });
    cache.set(cacheKey, { expiresAt: Date.now() + cacheMinutes * 60 * 1000, data });
    return json(200, data, 300);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return json(404, { error: error.message, details: error.details });
    }
    const message = error instanceof Error ? error.message : String(error);
    context.error(`Menüplan konnte nicht geladen werden: ${message}`);
    return json(502, { error: 'Menüplan konnte nicht von sv-gastronomie.ch geladen werden', detail: message });
  }
}

app.http('menuplan', {
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: menuplan
});
