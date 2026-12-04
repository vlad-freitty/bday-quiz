import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, adminToken } from './lib/auth';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === '/admin/login') return NextResponse.next();
  const token = await adminToken();
  const ok = token !== null && req.cookies.get(ADMIN_COOKIE)?.value === token;
  if (ok) return NextResponse.next();
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: token === null ? 'ADMIN_PASSWORD не заданий' : 'Потрібен вхід' }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = '/admin/login';
  url.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/admin/:path*', '/host/:path*', '/api/admin/:path*', '/api/host/:path*'],
};
