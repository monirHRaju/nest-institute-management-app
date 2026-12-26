import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Only the API receives the HttpOnly refresh cookie. Never copy it to the admin host.
  const accessToken = request.cookies.get('access_token')?.value;
  if (pathname.startsWith('/dashboard') && !accessToken) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  if ((pathname === '/login' || pathname === '/') && accessToken) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Apply middleware to /dashboard/*, /login, and /
  matcher: ['/', '/login', '/dashboard/:path*'],
};
