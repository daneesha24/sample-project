import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { createLibraryStore } from './store.js';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': config.corsOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...corsHeaders(),
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

export function createApiServer(store = createLibraryStore()) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const { pathname, searchParams } = url;

    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders());
      res.end();
      return;
    }

    if (pathname === '/api/health' && req.method === 'GET') {
      sendJson(res, 200, { status: 'ok', uptimeSeconds: Math.round(process.uptime()) });
      return;
    }

    if (pathname === '/api/summary' && req.method === 'GET') {
      sendJson(res, 200, store.getSummary());
      return;
    }

    if (pathname === '/api/books' && req.method === 'GET') {
      const books = store.listBooks({
        q: searchParams.get('q') || '',
        category: searchParams.get('category') || '',
        availability: searchParams.get('availability') || '',
      });
      sendJson(res, 200, { books });
      return;
    }

    if (pathname === '/api/books' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const result = store.addBook(body);
        if (result.error) {
          sendJson(res, result.status, { error: result.error });
          return;
        }
        sendJson(res, 201, { book: result.book });
      } catch {
        sendJson(res, 400, { error: 'Invalid JSON body.' });
      }
      return;
    }

    const bookMatch = pathname.match(/^\/api\/books\/(\d+)$/);
    if (bookMatch && req.method === 'DELETE') {
      const result = store.removeBook(Number(bookMatch[1]));
      if (result.error) {
        sendJson(res, result.status, { error: result.error });
        return;
      }
      res.writeHead(204, corsHeaders());
      res.end();
      return;
    }

    if (pathname === '/api/members' && req.method === 'GET') {
      const members = store.listMembers({ q: searchParams.get('q') || '' });
      sendJson(res, 200, { members });
      return;
    }

    if (pathname === '/api/members' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const result = store.addMember(body);
        if (result.error) {
          sendJson(res, result.status, { error: result.error });
          return;
        }
        sendJson(res, 201, { member: result.member });
      } catch {
        sendJson(res, 400, { error: 'Invalid JSON body.' });
      }
      return;
    }

    if (pathname === '/api/loans' && req.method === 'GET') {
      const loans = store.listLoans({ status: searchParams.get('status') || 'all' });
      sendJson(res, 200, { loans });
      return;
    }

    if (pathname === '/api/loans' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const result = store.issueLoan(body);
        if (result.error) {
          sendJson(res, result.status, { error: result.error });
          return;
        }
        sendJson(res, 201, { loan: result.loan });
      } catch {
        sendJson(res, 400, { error: 'Invalid JSON body.' });
      }
      return;
    }

    const returnMatch = pathname.match(/^\/api\/loans\/(\d+)\/return$/);
    if (returnMatch && req.method === 'POST') {
      const result = store.returnLoan(Number(returnMatch[1]));
      if (result.error) {
        sendJson(res, result.status, { error: result.error });
        return;
      }
      sendJson(res, 200, { loan: result.loan });
      return;
    }

    sendJson(res, 404, { error: 'API route not found' });
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const server = createApiServer();
  server.listen(config.port, config.host, () => {
    console.log(`Library backend API running at http://${config.host}:${config.port}`);
  });
}
