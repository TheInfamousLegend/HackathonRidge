import { createServer } from 'node:http';
import { compareShade } from './shade.mjs';

const maxBodyBytes = 512 * 1024;

function respond(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

const server = createServer(async (request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  const path = request.url.split('?')[0];
  if (request.method === 'GET' && path === '/api/health') {
    return respond(response, 200, { status: 'ok' });
  }
  if (path !== '/api/shade') return respond(response, 404, { error: 'Route not found' });
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return response.end();
  }
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST, OPTIONS');
    return respond(response, 405, { error: 'Use POST for shade comparisons' });
  }

  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of request) {
      size += chunk.length;
      if (size <= maxBodyBytes) chunks.push(chunk);
    }
    if (size > maxBodyBytes) return respond(response, 413, { error: 'Request body is too large' });
    const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return respond(response, 200, compareShade(input));
  } catch (error) {
    if (error instanceof SyntaxError) return respond(response, 400, { error: 'Expected valid JSON' });
    if (error instanceof TypeError) return respond(response, 400, { error: error.message });
    console.error(error);
    if (!response.destroyed) respond(response, 500, { error: 'Shade comparison failed' });
  }
});

server.listen(Number(process.env.PORT ?? 3000), '0.0.0.0', () => {
  console.log(`CoolBlock API listening on port ${server.address().port}`);
});
