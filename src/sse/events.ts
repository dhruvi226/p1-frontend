import * as http from 'http';
import { getSessionFromCookie } from '../auth/middleware';

interface SSEClient {
  res: http.ServerResponse;
  userId: number;
  role: string;
  connectedAt: number;
}

const clients: Map<string, SSEClient> = new Map();
let clientIdCounter = 0;

export function handleSSE(req: http.IncomingMessage, res: http.ServerResponse): void {
  const lastEventId = req.headers['last-event-id'] as string | undefined;

  if (lastEventId) {
    const oldClient = clients.get(lastEventId);
    if (oldClient) {
      setupSSEConnection(res, oldClient.userId, oldClient.role);
      return;
    }
  }

  const session = getSessionFromCookie(req);
  if (!session) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Authentication required' }));
    return;
  }

  setupSSEConnection(res, session.userId, session.role);
}

function setupSSEConnection(res: http.ServerResponse, userId: number, role: string): void {
  const clientId = `sse_${++clientIdCounter}_${Date.now()}`;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  res.write(`id: ${clientId}\nevent: connected\ndata: ${JSON.stringify({ clientId, userId })}\n\n`);

  clients.set(clientId, { res, userId, role, connectedAt: Date.now() });

  const heartbeat = setInterval(() => {
    try {
      res.write(`id: ${clientId}\nevent: heartbeat\ndata: ${JSON.stringify({ time: Date.now() })}\n\n`);
    } catch {
      clearInterval(heartbeat);
      clients.delete(clientId);
    }
  }, 30000);

  res.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(clientId);
  });
}

export function broadcastEvent(event: string, data: unknown, targetRoles?: string[]): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

  for (const [id, client] of clients.entries()) {
    if (targetRoles && !targetRoles.includes(client.role)) continue;
    try {
      client.res.write(`id: ${id}\n${payload}`);
    } catch {
      clients.delete(id);
    }
  }
}

export function sendToUser(userId: number, event: string, data: unknown): void {
  for (const [id, client] of clients.entries()) {
    if (client.userId !== userId) continue;
    try {
      client.res.write(`id: ${id}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      clients.delete(id);
    }
  }
}
