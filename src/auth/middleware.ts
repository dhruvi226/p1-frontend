import * as http from 'http';
import * as crypto from 'crypto';
import { apiRequest } from '../utils/api';

interface Session {
  token: string;
  userId: number;
  username: string;
  role: string;
  fullName: string;
}

const sessions: Map<string, Session> = new Map();

export function getSessionFromCookie(req: http.IncomingMessage): Session | null {
  const cookieHeader = req.headers.cookie || '';
  const cookies: Record<string, string> = {};
  cookieHeader.split(';').forEach(c => {
    const [key, val] = c.trim().split('=');
    if (key && val) cookies[key] = decodeURIComponent(val);
  });

  const sessionId = cookies['session_id'];
  if (!sessionId) return null;

  return sessions.get(sessionId) || null;
}

export function createSession(
  res: http.ServerResponse,
  token: string,
  user: { user_id: number; username: string; role: string; full_name: string }
): string {
  const sessionId = crypto.randomBytes(32).toString('hex');
  sessions.set(sessionId, {
    token,
    userId: user.user_id,
    username: user.username,
    role: user.role,
    fullName: user.full_name,
  });

  res.setHeader('Set-Cookie',
    `session_id=${sessionId}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${24 * 3600}`
  );
  return sessionId;
}

export function destroySession(req: http.IncomingMessage, res: http.ServerResponse): void {
  const session = getSessionFromCookie(req);
  if (session) {
    const cookieHeader = req.headers.cookie || '';
    const match = cookieHeader.match(/session_id=([^;]+)/);
    if (match) sessions.delete(match[1]);
  }
  res.setHeader('Set-Cookie', 'session_id=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
}

export function requireAuth(
  req: http.IncomingMessage,
  res: http.ServerResponse
): Session | null {
  const session = getSessionFromCookie(req);
  if (!session) {
    res.writeHead(302, { Location: '/login' });
    res.end();
    return null;
  }
  return session;
}
