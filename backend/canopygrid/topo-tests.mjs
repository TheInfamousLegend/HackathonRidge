import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DISTRICT_TOPO_META,
  buildTopographicModel,
  exportTopographyObj,
} from './browser/topography.js';
import { newPlan, optimize, paint } from './browser/index.js';
import { createApiServer } from '../server.mjs';
import { compareShade } from '../shade.mjs';
import { prepare, rankRoofs } from '../../atlas/model.js';

test('Oakville and Mississauga 3D topographic models build valid meshes, contours, and parcels', () => {
  for (const district of ['speers', 'hurontario', 'lakeshore']) {
    const model = buildTopographicModel(district);
    assert.equal(model.district, district);
    assert.equal(model.parcels.length, 96);
    assert.equal(model.grid.elevations.length, model.grid.cols * model.grid.rows);
    assert.equal(model.mesh.positions.length, model.grid.cols * model.grid.rows * 3);
    assert.ok(model.contours.length > 20);
    assert.ok(model.buildings.length > 10);
    assert.ok(model.grid.maxRealElevM > model.grid.minRealElevM);
  }

  assert.equal(DISTRICT_TOPO_META.speers.municipality, 'Oakville, ON');
  assert.equal(DISTRICT_TOPO_META.hurontario.municipality, 'Mississauga, ON');
  assert.equal(DISTRICT_TOPO_META.lakeshore.municipality, 'Mississauga, ON');

  const opt = optimize(newPlan('speers')).plan;
  const optModel = buildTopographicModel(opt);
  assert.ok(optModel.trees.some((t) => t.kind === 'proposed'));
  const obj = exportTopographyObj(optModel);
  assert.match(obj, /o terrain_speers/);
  assert.match(obj, /o building_/);

  // Bioswale excavation updates parcelTopos elevation & slope consistently with mesh
  const baseSpeers = buildTopographicModel('speers');
  const swalePlan = paint(newPlan('speers'), 'p3', 'bioswale');
  const swaleSpeers = buildTopographicModel(swalePlan);
  assert.ok(
    swaleSpeers.parcels[3].meanElevM < baseSpeers.parcels[3].meanElevM,
    'bioswale excavation should lower parcel mean elevation',
  );
});

test('Elevation-aware 3D shade comparison and Oakville GIS roof screening work', () => {
  // Elevated building on terrain baseY = 10 casts shadow on sample at y = 10
  const shade = compareShade({
    sun: { azimuthDeg: 180, elevationDeg: 45 },
    buildings: [{ min: { x: -2, z: 2 }, max: { x: 2, z: 6 }, baseY: 10, height: 6 }],
    existingTrees: [],
    proposedTrees: [],
    samples: [{ x: 0, z: 0, y: 10 }],
  });
  assert.equal(shade.baseline.shadedCount, 1);
  assert.deepEqual(shade.samples[0], {
    x: 0,
    z: 0,
    baselineShaded: true,
    proposalShaded: true,
  });
  assert.throws(
    () => compareShade({
      sun: { azimuthDeg: 180, elevationDeg: 45 },
      buildings: [{ min: { x: -2, z: 2 }, max: { x: 2, z: 6 }, baseY: '10', height: 6 }],
      existingTrees: [],
      proposedTrees: [],
      samples: [{ x: 0, z: 0 }],
    }),
    /buildings\[0\]\.baseY must be a number/,
  );

  const speersJson = JSON.parse(
    fs.readFileSync(new URL('../../atlas/speers.json', import.meta.url), 'utf8'),
  );
  const buildings = prepare(speersJson);
  assert.equal(buildings.length, speersJson.buildings.length);
  const julyRank = rankRoofs(buildings, 6);
  assert.ok(julyRank[0].area > 0);
});

test('Backend API serves frontend, districts, 3D topography, plans CRUD, and shade endpoint', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'canopygrid-plans-'));
  const plansFile = path.join(tmpDir, 'plans.json');
  const server = createApiServer({ plansFile });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /CanopyGrid/);
    assert.doesNotMatch(html, /href="\/viewer"/);

    const jsRes = await fetch(`${base}/planner.js`);
    assert.equal(jsRes.status, 200);
    assert.match(await jsRes.text(), /Interactive 3D topographic terrain of the selected/);
    const shellRes = await fetch(`${base}/planner-shell.js`);
    assert.equal(shellRes.status, 200);
    assert.equal((await fetch(`${base}/viewer`)).status, 404);

    for (const asset of ['/urban-park.jpg', '/parks/alder.jpg', '/atlas/view.js', '/atlas/speers.json']) {
      const response = await fetch(`${base}${asset}`);
      assert.equal(response.status, 200, `${asset} should be served`);
    }
    assert.equal((await fetch(`${base}/cube-studio.html`)).status, 404);
    assert.equal((await fetch(`${base}/cube-studio.js`)).status, 404);

    const browserModule = await fetch(`${base}/backend/canopygrid/browser/index.js`);
    assert.equal(browserModule.status, 200);

    const distRes = await fetch(`${base}/api/districts`).then((r) => r.json());
    assert.equal(distRes.districts.length, 3);

    const topo = await fetch(`${base}/api/topography?district=lakeshore&cols=25&rows=17`).then((r) => r.json());
    assert.equal(topo.district, 'lakeshore');
    assert.equal(topo.parcels.length, 96);

    const objRes = await fetch(`${base}/api/topography`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ district: 'hurontario', cols: 17, rows: 13, format: 'obj' }),
    });
    assert.equal(objRes.status, 200);
    assert.match(await objRes.text(), /o terrain_hurontario/);

    fs.writeFileSync(plansFile, '{', 'utf8');
    assert.equal((await fetch(`${base}/api/plans`)).status, 500);
    const corruptSave = await fetch(`${base}/api/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Must not overwrite corrupt data', plan: newPlan() }),
    });
    assert.equal(corruptSave.status, 500);
    assert.equal(fs.readFileSync(plansFile, 'utf8'), '{');
    fs.rmSync(plansFile);

    // Plans CRUD
    const plan = optimize(newPlan('speers')).plan;
    const saved = await fetch(`${base}/api/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Speers Test Plan', plan }),
    });
    assert.equal(saved.status, 201);
    const { record } = await saved.json();
    assert.equal(record.name, 'Speers Test Plan');

    const listed = await fetch(`${base}/api/plans`).then((r) => r.json());
    assert.equal(listed.plans.length, 1);

    const del = await fetch(`${base}/api/plans/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
    assert.equal(del.status, 200);

    // Shade comparison
    const shade = await fetch(`${base}/api/shade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sun: { azimuthDeg: 180, elevationDeg: 90 },
        buildings: [],
        existingTrees: [],
        proposedTrees: [{ x: 0, z: 0, radius: 2, centerHeight: 4 }],
        samples: [{ x: 0, z: 0 }, { x: 3, z: 0 }],
      }),
    }).then((r) => r.json());
    assert.equal(shade.baseline.shadedCount, 0);
    assert.equal(shade.proposal.shadedCount, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
