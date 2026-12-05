# CoolBlock shade API

Run from the repository root with Node.js 20 or later.

```sh
node backend/server.mjs
```

The API listens on port 3000 by default. Set `PORT` to use a different port.
`GET /api/health` returns `{"status":"ok"}`.

The root URL serves the CanopyGrid planner. Open `/viewer` for the interactive
Oakville–Mississauga 3D terrain viewer. Its district, relief, contour, and
optimized-plan controls use the `/api/topography` endpoints; **Export .OBJ**
downloads the terrain and modeled buildings. The topographic presets are
illustrative, not survey-grade GIS data.

## Compare a baseline and proposal

```sh
curl http://localhost:3000/api/shade \
  -H 'Content-Type: application/json' \
  -d '{
    "sun": {"azimuthDeg": 180, "elevationDeg": 90},
    "buildings": [],
    "existingTrees": [],
    "proposedTrees": [{"x": 0, "z": 0, "radius": 2, "centerHeight": 4}],
    "samples": [{"x": 0, "z": 0}, {"x": 3, "z": 0}]
  }'
```

This example returns 0% baseline shade and 50% proposal shade. The per-sample
results let the 3D editor highlight points that gain shade. Use the returned
`sunDirection` as a vector pointing from the ground toward the light.

Coordinates are metres in Three.js orientation. Ground is y = 0, +x is east,
and −z is north. Azimuth is measured clockwise from north and elevation is
measured above the horizon. To model a building, send
`{"min":{"x":0,"z":0},"max":{"x":8,"z":6},"height":10}`.
Trees are opaque spherical canopies. Buildings and existing trees contribute to
both designs. Proposed trees contribute only to the proposal.

Use evenly spaced samples over the walking surface to estimate its shaded area.
The API measures direct-sun obstruction with simplified geometry. It does not
predict air temperature, canopy growth, or seasonal leaf cover.
