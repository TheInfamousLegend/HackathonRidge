import { createServer } from 'node:http';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import { compareShade } from './shade.mjs';
import {
  DISTRICT_TOPO_META,
  buildTopographicModel,
  exportTopographyObj,
} from './canopygrid/browser/topography.js';
import { districts } from './canopygrid/browser/data.js';
import { simulate, validate } from './canopygrid/browser/engine.js';

const maxBodyBytes = 512 * 1024;
const backendDir = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = normalize(join(backendDir, '..'));
const defaultPlansFile = join(backendDir, 'data', 'plans.json');

class PlansStoreError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'PlansStoreError';
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.obj': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

function respond(response, status, body, contentType = 'application/json; charset=utf-8') {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  response.writeHead(status, {
    'Content-Type': contentType,
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  response.end(payload);
}

function isValidDistrict(id) {
  return typeof id === 'string' && Object.hasOwn(districts, id);
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= maxBodyBytes) chunks.push(chunk);
  }
  if (size > maxBodyBytes) {
    throw Object.assign(new Error('Request body is too large'), { status: 413 });
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function readPlansStore(plansFile) {
  let raw;
  try {
    raw = readFileSync(plansFile, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new PlansStoreError('Could not read the saved plans file', { cause: error });
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new PlansStoreError('The saved plans file contains invalid JSON', { cause: error });
  }
  if (!parsed || !Array.isArray(parsed.plans)) {
    throw new PlansStoreError('The saved plans file must contain a plans array');
  }
  return parsed.plans;
}

function writePlansStore(plansFile, plans) {
  const tmp = `${plansFile}.${process.pid}.${Date.now()}.tmp`;
  try {
    mkdirSync(dirname(plansFile), { recursive: true });
    writeFileSync(tmp, JSON.stringify({ plans }, null, 2), 'utf8');
    renameSync(tmp, plansFile);
  } catch (error) {
    throw new PlansStoreError('Could not write the saved plans file', { cause: error });
  }
}

async function serveStatic(relativePath, response) {
  const cleanRel = relativePath.replace(/^\/+/, '');
  const fullPath = normalize(join(repoRoot, cleanRel));
  const fromRoot = relative(repoRoot, fullPath);
  if (fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot)) {
    return respond(response, 403, { error: 'Forbidden' });
  }
  try {
    const content = await readFile(fullPath);
    const mime = MIME_TYPES[extname(fullPath)] || 'application/octet-stream';
    response.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': content.length,
      'Access-Control-Allow-Origin': '*',
    });
    response.end(content);
  } catch {
    return respond(response, 404, { error: 'Route not found' });
  }
}

export function createApiServer(options = {}) {
  const plansFile = options.plansFile || defaultPlansFile;

  return createServer(async (request, response) => {
    const url = new URL(request.url || '/', 'http://localhost');
    const path = url.pathname;
    const method = (request.method || 'GET').toUpperCase();

    if (method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      return response.end();
    }

    if (method === 'GET' && path === '/api/health') {
      return respond(response, 200, { status: 'ok' });
    }

    if (method === 'GET' && path === '/api/districts') {
      const list = Object.keys(districts).map((id) => {
        const model = buildTopographicModel(id, { cols: 25, rows: 17 });
        return {
          id,
          ...DISTRICT_TOPO_META[id],
          elevationRangeM: {
            localMin: model.grid.minElevM,
            localMax: model.grid.maxElevM,
            realMinASL: model.grid.minRealElevM,
            realMaxASL: model.grid.maxRealElevM,
          },
          buildingCount: model.buildings.length,
          existingTreeCount: model.trees.length,
        };
      });
      return respond(response, 200, { districts: list });
    }

    if (method === 'GET' && path === '/api/topography') {
      const district = url.searchParams.get('district') || 'speers';
      if (!isValidDistrict(district)) {
        return respond(response, 400, {
          error: `Unknown district "${district}". Expected speers, hurontario, or lakeshore.`,
        });
      }
      const model = buildTopographicModel(district, {
        cols: Number(url.searchParams.get('cols')) || 49,
        rows: Number(url.searchParams.get('rows')) || 33,
        reliefScale: Number(url.searchParams.get('reliefScale')) || 1.0,
        contourIntervalM: Number(url.searchParams.get('contourIntervalM')) || 1.0,
      });
      if (url.searchParams.get('format') === 'obj') {
        return respond(response, 200, exportTopographyObj(model), 'text/plain; charset=utf-8');
      }
      return respond(response, 200, model);
    }

    if (method === 'POST' && path === '/api/topography') {
      try {
        const input = await readJson(request);
        const district = input.district || 'speers';
        if (!isValidDistrict(district)) {
          return respond(response, 400, {
            error: `Unknown district "${district}". Expected speers, hurontario, or lakeshore.`,
          });
        }
        const model = buildTopographicModel(district, {
          cols: Number(input.cols) || 49,
          rows: Number(input.rows) || 33,
          reliefScale: Number(input.reliefScale) || 1.0,
          contourIntervalM: Number(input.contourIntervalM) || 1.0,
          edits: input.edits && typeof input.edits === 'object' ? input.edits : {},
        });
        if (input.format === 'obj') {
          return respond(response, 200, exportTopographyObj(model), 'text/plain; charset=utf-8');
        }
        return respond(response, 200, model);
      } catch (error) {
        if (error instanceof SyntaxError) return respond(response, 400, { error: 'Expected valid JSON' });
        if (error?.status === 413) return respond(response, 413, { error: error.message });
        console.error(error);
        return respond(response, 500, { error: 'Topographic model generation failed' });
      }
    }

    if (path === '/api/plans') {
      if (method === 'GET') {
        try {
          const plans = readPlansStore(plansFile).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
          return respond(response, 200, { plans });
        } catch (error) {
          console.error(error);
          return respond(response, 500, { error: 'Saved plans are unavailable' });
        }
      }
      if (method === 'POST') {
        try {
          const input = await readJson(request);
          const name = typeof input.name === 'string' ? input.name.trim() : '';
          if (!name) return respond(response, 400, { error: 'Plan name is required' });
          const validPlan = validate(input.plan);
          simulate(validPlan);
          const plans = readPlansStore(plansFile);
          const id = typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID();
          const record = { id, name: name.slice(0, 80), savedAt: Date.now(), plan: validPlan };
          const idx = plans.findIndex((p) => p.id === id);
          if (idx >= 0) plans[idx] = record;
          else plans.push(record);
          writePlansStore(plansFile, plans);
          return respond(response, idx >= 0 ? 200 : 201, { record });
        } catch (error) {
          if (error instanceof SyntaxError) return respond(response, 400, { error: 'Expected valid JSON' });
          if (error instanceof PlansStoreError) {
            console.error(error);
            return respond(response, 500, { error: 'Saved plans could not be stored' });
          }
          return respond(response, 400, { error: error?.message || 'Invalid plan payload' });
        }
      }
    }

    if (method === 'DELETE' && path.startsWith('/api/plans/')) {
      try {
        const id = decodeURIComponent(path.slice('/api/plans/'.length)).trim();
        const plans = readPlansStore(plansFile);
        const next = plans.filter((p) => p.id !== id);
        if (next.length === plans.length) return respond(response, 404, { error: 'Plan not found' });
        writePlansStore(plansFile, next);
        return respond(response, 200, { deleted: id });
      } catch (error) {
        if (error instanceof URIError) return respond(response, 400, { error: 'Invalid plan id' });
        console.error(error);
        return respond(response, 500, { error: 'Saved plans could not be updated' });
      }
    }

    if (path === '/api/shade') {
      if (method !== 'POST') {
        response.setHeader('Allow', 'POST, OPTIONS');
        return respond(response, 405, { error: 'Use POST for shade comparisons' });
      }
      try {
        const input = await readJson(request);
        return respond(response, 200, compareShade(input));
      } catch (error) {
        if (error instanceof SyntaxError) return respond(response, 400, { error: 'Expected valid JSON' });
        if (error instanceof TypeError) return respond(response, 400, { error: error.message });
        if (error?.status === 413) return respond(response, 413, { error: error.message });
        console.error(error);
        if (!response.destroyed) respond(response, 500, { error: 'Shade comparison failed' });
      }
      return;
    }

    if (method === 'GET' && path === '/') {
      return serveStatic('index.html', response);
    }
    if (
      method === 'GET' &&
      (path === '/index.html' ||
        path === '/planner.css' ||
        path === '/tokens.css' ||
        path === '/base.css' ||
        path === '/planner.js' ||
        path === '/planner-shell.js' ||
        path === '/urban-park.jpg' ||
        path.startsWith('/atlas/') ||
        path.startsWith('/parks/') ||
        path.startsWith('/backend/canopygrid/browser/'))
    ) {
      return serveStatic(path, response);
    }

    return respond(response, 404, { error: 'Route not found' });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createApiServer();
  server.listen(Number(process.env.PORT ?? 3000), () => {
    console.log(`CanopyGrid 3D Topographic & CoolBlock API listening on port ${server.address().port}`);
  });
}
