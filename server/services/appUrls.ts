import type { AppId, AppOriginMap } from '../../src/types/models.ts';

const VALID_APPS: AppId[] = [
  'signatures',
  'admin',
  'addin',
  'attributes',
  'user-info',
  'insights',
  'delivery',
];

export function isValidAppId(val?: string | null): val is AppId {
  return Boolean(val && VALID_APPS.includes(val as AppId));
}

export function resolveAppFromHost(
  hostname: string,
  explicitRole?: string | null,
  searchParamApp?: string | null
): AppId {
  if (isValidAppId(searchParamApp)) return searchParamApp;
  const host = (hostname || '').toLowerCase();
  if (host === 'admin.localhost' || host.startsWith('admin.') || host.startsWith('zedtwo-admin.')) {
    return 'admin';
  }
  if (
    host === 'signatures.localhost' ||
    host.startsWith('signatures.') ||
    host.startsWith('zedtwo-signatures.')
  ) {
    return 'signatures';
  }
  if (host.startsWith('attributes.') || host.startsWith('zedtwo-attributes.')) return 'attributes';
  if (host.startsWith('user-info.') || host.startsWith('zedtwo-user-info.')) return 'user-info';
  if (host.startsWith('insights.') || host.startsWith('zedtwo-insights.')) return 'insights';
  if (host.startsWith('delivery.') || host.startsWith('zedtwo-delivery.')) return 'delivery';
  if (host.startsWith('addin.') || host.startsWith('zedtwo-addin.')) return 'addin';
  if (isValidAppId(explicitRole)) return explicitRole;
  return 'signatures';
}

export function resolveAppOriginMap(opts: {
  currentOrigin: string;
  adminOrigin?: string | null;
  signaturesOrigin?: string | null;
  hubOrigin?: string | null;
  authBrokerOrigin?: string | null;
}): AppOriginMap {
  let parsed: URL;
  try {
    parsed = new URL(opts.currentOrigin);
  } catch {
    parsed = new URL('http://localhost:5173');
  }

  const proto = parsed.protocol;
  const hostname = parsed.hostname.toLowerCase();
  const portSuffix = parsed.port ? `:${parsed.port}` : '';

  let admin = opts.adminOrigin?.trim() || '';
  let signatures = opts.signaturesOrigin?.trim() || '';
  let hub = opts.hubOrigin?.trim() || '';
  let authBroker = opts.authBrokerOrigin?.trim() || '';

  if (!admin || !signatures || !hub || !authBroker) {
    if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
      admin ||= `${proto}//admin.localhost${portSuffix}`;
      signatures ||= `${proto}//signatures.localhost${portSuffix}`;
      hub ||= `${proto}//localhost${portSuffix}`;
      authBroker ||= `${proto}//localhost${portSuffix}`;
    } else if (hostname.endsWith('.workers.dev')) {
      // *.workers.dev uses single-level subdomain: <worker>.<account>.workers.dev
      const parts = hostname.split('.');
      const accountDomain = parts.slice(1).join('.');
      admin ||= `${proto}//zedtwo-admin.${accountDomain}`;
      signatures ||= `${proto}//zedtwo-signatures.${accountDomain}`;
      hub ||= `${proto}//zedtwo-email-signatures.${accountDomain}`;
      authBroker ||= `${proto}//zedtwo-email-signatures.${accountDomain}`;
    } else if (/^\d+\.\d+\.\d+\.\d+$/.test(hostname) || hostname === '127.0.0.1') {
      // Ephemeral test or direct-IP server stays on same origin
      admin ||= parsed.origin;
      signatures ||= parsed.origin;
      hub ||= parsed.origin;
      authBroker ||= parsed.origin;
    } else {
      // Custom domain: admin.<root>, signatures.<root>
      const rootDomain = hostname.replace(/^(admin|signatures|hub|app|www)\./, '');
      admin ||= `${proto}//admin.${rootDomain}${portSuffix}`;
      signatures ||= `${proto}//signatures.${rootDomain}${portSuffix}`;
      hub ||= `${proto}//${rootDomain}${portSuffix}`;
      authBroker ||= `${proto}//${rootDomain}${portSuffix}`;
    }
  }

  return { admin, signatures, hub, authBroker };
}

export function resolveAppTargetUrl(
  targetApp: AppId,
  appUrls: AppOriginMap,
  currentOrigin: string,
  nav?: string
): string {
  const baseOrigin =
    targetApp === 'admin'
      ? appUrls.admin
      : targetApp === 'signatures'
      ? appUrls.signatures
      : appUrls.signatures || appUrls.hub || currentOrigin;
  const url = new URL('/', baseOrigin);
  // Keep explicit ?app=... when target shares origin (e.g. non-admin Studio tools or IP fallback)
  const targetHost = url.hostname.toLowerCase();
  const impliedApp = resolveAppFromHost(targetHost);
  if (impliedApp !== targetApp || url.origin === currentOrigin) {
    url.searchParams.set('app', targetApp);
  }
  if (nav) {
    url.searchParams.set('nav', nav);
  }
  return url.toString();
}

export function shouldOpenInSeparateWindow(currentApp: AppId, targetApp: AppId): boolean {
  if (targetApp === currentApp) return false;
  if (currentApp === 'admin' && targetApp !== 'admin') return true;
  if (targetApp === 'admin' && currentApp !== 'admin') return true;
  return false;
}

export function isAllowedReturnOrigin(
  candidateOrigin: string,
  appUrls: AppOriginMap,
  currentOrigin: string
): boolean {
  try {
    const parsed = new URL(candidateOrigin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const norm = parsed.origin;
    if (
      norm === currentOrigin ||
      norm === appUrls.admin ||
      norm === appUrls.signatures ||
      norm === appUrls.hub ||
      norm === appUrls.authBroker
    ) {
      return true;
    }
    const h = parsed.hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.localhost') || h === '127.0.0.1') {
      return true;
    }
    if (h.endsWith('.workers.dev')) {
      const currentWorkersAccount = new URL(appUrls.authBroker).hostname.split('.').slice(1).join('.');
      if (currentWorkersAccount && h.endsWith(`.${currentWorkersAccount}`)) return true;
    }
    return false;
  } catch {
    return false;
  }
}
