import http from 'node:http';
import typeAnalyzeHandler from '../api/analyze.ts';

const HOST = '127.0.0.1';
const PORT = Number(process.env.LOCAL_API_PORT) || 3001;
const MAX_BODY_BYTES = 6 * 1024 * 1024; // Accommodates redacted JPEG base64 payloads (~4.2MB)

function sendJson(res, statusCode, payload) {
  if (!res.headersSent) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
  }
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        const err = new Error('PAYLOAD_TOO_LARGE');
        err.code = 'PAYLOAD_TOO_LARGE';
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('INVALID_JSON');
        err.code = 'INVALID_JSON';
        reject(err);
      }
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);

  if (url.pathname !== '/api/analyze') {
    sendJson(res, 404, { error: 'NOT_FOUND', message: 'Route not found.' });
    return;
  }

  let parsedBody = {};
  if (req.method === 'POST') {
    try {
      parsedBody = await readJsonBody(req);
    } catch (err) {
      if (err && err.code === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, {
          error: 'PAYLOAD_TOO_LARGE',
          message: 'Request payload exceeds the maximum allowed size.',
        });
        return;
      }
      sendJson(res, 400, {
        error: 'INVALID_JSON',
        message: 'Request body must be valid JSON.',
      });
      return;
    }
  }

  // Minimal VercelRequest / VercelResponse adapter delegating directly to api/analyze.ts
  const reqAdapter = Object.assign(req, {
    body: parsedBody,
    query: Object.fromEntries(url.searchParams.entries()),
  });

  const resAdapter = res;
  resAdapter.status = (code) => {
    res.statusCode = code;
    return resAdapter;
  };
  resAdapter.json = (data) => {
    sendJson(res, res.statusCode || 200, data);
    return resAdapter;
  };
  resAdapter.send = (data) => {
    if (typeof data === 'object' && data !== null) {
      sendJson(res, res.statusCode || 200, data);
    } else {
      res.end(data == null ? '' : String(data));
    }
    return resAdapter;
  };

  try {
    await typeAnalyzeHandler(reqAdapter, resAdapter);
  } catch {
    if (!res.writableEnded) {
      sendJson(res, 500, {
        error: 'INTERNAL_ERROR',
        message: 'Local API server encountered an unexpected error.',
      });
    }
  }
});

server.listen(PORT, HOST, () => {
  const configured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
  console.log(
    `[local-api] Listening on http://${HOST}:${PORT}/api/analyze (GEMINI_API_KEY configured: ${configured ? 'yes' : 'no'})`,
  );
});
