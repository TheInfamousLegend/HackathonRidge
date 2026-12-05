import * as T from "./three.module.js";
import { WIDTH, DEPTH, elevation } from "./model.js";

function groundTexture(data) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = Math.round((2048 * DEPTH) / WIDTH);
  const ctx = canvas.getContext("2d");
  ctx.scale(canvas.width / WIDTH, canvas.height / DEPTH);
  ctx.translate(WIDTH / 2, DEPTH / 2);
  ctx.fillStyle = "#b3b9ae";
  ctx.fillRect(-WIDTH / 2, -DEPTH / 2, WIDTH, DEPTH);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  function stroke(path, width, color) {
    ctx.beginPath();
    path.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  for (const road of data.roads) {
    const main = /SPEERS|KERR/.test(road.name),
      width = road.rail ? 2 : main ? 16 : 8;
    stroke(road.path, width + 2, road.rail ? "#757975" : "#d7d7c9");
    stroke(road.path, width, road.rail ? "#737777" : "#909697");
    if (main) {
      ctx.setLineDash([4, 5]);
      stroke(road.path, 0.5, "#e8dbad");
      ctx.setLineDash([]);
    }
  }
  const labelled = new Set();
  for (const road of data.roads.filter((r) => !r.rail)) {
    if (labelled.has(road.name)) continue;
    const pts = road.path.filter(
      ([x, z]) => Math.abs(x) < 365 && Math.abs(z) < 220,
    );
    if (pts.length < 2) continue;
    const a = pts[0],
      b = pts.at(-1);
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 60) continue;
    let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (Math.abs(angle) > Math.PI / 2) angle += Math.PI;
    ctx.save();
    ctx.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    ctx.rotate(angle);
    ctx.textAlign = "center";
    ctx.font = "bold 4.8px sans-serif";
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#d9dacf";
    ctx.strokeText(road.name, 0, -2);
    ctx.fillStyle = "#394446";
    ctx.fillText(road.name, 0, -2);
    ctx.restore();
    labelled.add(road.name);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function createMap(host, data, buildings, onSelect) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-label",
    "Speers Road 3D map. Arrow keys pan. Use the building selector for keyboard inspection.",
  );
  host.append(canvas);
  const scene = new T.Scene();
  scene.background = new T.Color("#c9d1d6");
  const camera = new T.OrthographicCamera(-500, 500, 350, -350, 1, 4000);
  const controls = new T.OrbitControls(camera, canvas);
  controls.maxPolarAngle = 1.3;
  controls.minZoom = 0.65;
  controls.maxZoom = 8;
  controls.mouseButtons = {
    LEFT: T.MOUSE.ROTATE,
    MIDDLE: T.MOUSE.DOLLY,
    RIGHT: T.MOUSE.PAN,
  };
  controls.listenToKeyEvents(canvas);
  scene.add(new T.HemisphereLight(0xf4f7ff, 0x8d918a, 1.45));
  const sun = new T.DirectionalLight(0xfff3d8, 1.6);
  sun.position.set(-300, 620, 350);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -575,
    right: 575,
    top: 480,
    bottom: -480,
    near: 1,
    far: 1800,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.35;
  scene.add(sun);
  const datum = 85,
    pos = [],
    uv = [],
    idx = [],
    grid = data.dem;
  for (let j = 0; j < grid.length; j++)
    for (let i = 0; i < grid[j].length; i++) {
      const u = i / (grid[j].length - 1),
        v = j / (grid.length - 1);
      pos.push((u - 0.5) * WIDTH, grid[j][i] - datum, (v - 0.5) * DEPTH);
      uv.push(u, 1 - v);
      if (j && i) {
        const n = j * grid[j].length + i,
          l = grid[j].length;
        idx.push(n - l - 1, n - 1, n, n - l - 1, n, n - l);
      }
    }
  const terrain = new T.BufferGeometry();
  terrain.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  terrain.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  terrain.setIndex(idx);
  terrain.computeVertexNormals();
  const mapTexture = groundTexture(data);
  const ground = new T.Mesh(
    terrain,
    new T.MeshStandardMaterial({ map: mapTexture, roughness: 1 }),
  );
  ground.receiveShadow = true;
  scene.add(ground);
  const meshes = [],
    neutral = new T.MeshStandardMaterial({ color: 0xdedbd1, roughness: 0.9 }),
    accent = new T.MeshStandardMaterial({ color: 0xe4a944 });
  for (const b of buildings) {
    const outline = new T.ShapePath();
    for (const ring of b.rings) {
      outline.moveTo(ring[0][0], -ring[0][1]);
      for (const [x, z] of ring.slice(1)) outline.lineTo(x, -z);
    }
    const geom = new T.ExtrudeGeometry(outline.toShapes(false), {
      depth: (b.height ?? 6) + 2,
      bevelEnabled: true,
      bevelSize: 0.025,
      bevelThickness: 0.025,
      bevelSegments: 1,
    });
    geom.rotateX(-Math.PI / 2);
    const mesh = new T.Mesh(geom, neutral);
    mesh.position.y = b.base - datum - 2;
    mesh.userData.building = b;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.push(mesh);
    scene.add(mesh);
  }
  const treeMesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({ color: 0x657c63 }),
    data.trees.length,
  );
  const q = new T.Quaternion();
  data.trees.forEach(([x, z, h, w], i) => {
    const radius = Math.max(1, Math.min(10, (w || 5) / 2)),
      height = Math.min(28, Math.max(3, h || 7));
    treeMesh.setMatrixAt(
      i,
      new T.Matrix4().compose(
        new T.Vector3(x, elevation(grid, x, z) - datum + height * 0.65, z),
        q,
        new T.Vector3(radius, height * 0.35, radius),
      ),
    );
  });
  treeMesh.castShadow = true;
  scene.add(treeMesh);
  function draw() {
    renderer.render(scene, camera);
  }
  controls.addEventListener("change", draw);
  function reset(top = false) {
    controls.target.set(0, 5, 0);
    camera.position.set(top ? 0 : 240, top ? 800 : 530, top ? 0.01 : 680);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.update();
    draw();
  }
  function resize() {
    const { width: w, height: h } = host.getBoundingClientRect();
    if (!w || !h) return;
    const span = Math.max(590, (935 * h) / w);
    Object.assign(camera, {
      left: (-span * w) / h / 2,
      right: (span * w) / h / 2,
      top: span / 2,
      bottom: -span / 2,
    });
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    draw();
  }
  const obs = new ResizeObserver(resize);
  obs.observe(host);
  reset();
  resize();
  let pressed = null,
    active = null;
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    pressed = e.button === 0 ? [e.clientX, e.clientY] : null;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.buttons) return;
    const r = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      ),
      camera,
    );
    const hit = ray.intersectObjects(meshes, false)[0];
    canvas.style.cursor = hit ? "pointer" : "grab";
  });
  canvas.addEventListener("pointerup", (e) => {
    if (
      !pressed ||
      Math.hypot(e.clientX - pressed[0], e.clientY - pressed[1]) > 4
    )
      return;
    const r = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      ),
      camera,
    );
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) onSelect(hit.object.userData.building.id);
  });
  return {
    reset,
    month(m) {
      const day = (Date.UTC(2022, m, 15) - Date.UTC(2022, 0, 0)) / 86400000;
      const altitude =
        ((90 - 43.44 + 23.44 * Math.sin((2 * Math.PI * (284 + day)) / 365)) *
          Math.PI) /
        180;
      sun.position.set(0, 700 * Math.sin(altitude), 700 * Math.cos(altitude));
      draw();
    },
    pan(enabled) {
      controls.mouseButtons.LEFT = enabled ? T.MOUSE.PAN : T.MOUSE.ROTATE;
    },
    select(id) {
      if (active) active.material = neutral;
      active = meshes.find((m) => m.userData.building.id === id);
      if (active) active.material = accent;
      draw();
    },
    trees(show) {
      treeMesh.visible = show;
      draw();
    },
    zoom(f) {
      camera.zoom = Math.max(0.65, Math.min(8, camera.zoom * f));
      camera.updateProjectionMatrix();
      draw();
    },
    focus(id) {
      const b = buildings.find((item) => item.id === id);
      if (!b) return;
      const offset = camera.position.clone().sub(controls.target);
      controls.target.set(b.x, b.base - datum, b.z);
      camera.position.copy(controls.target).add(offset);
      camera.zoom = 2.25;
      camera.updateProjectionMatrix();
      controls.update();
      draw();
    },
    dispose() {
      obs.disconnect();
      controls.dispose();
      const materials = new Set();
      scene.traverse((obj) => {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => materials.add(m));
        else if (obj.material) materials.add(obj.material);
      });
      materials.add(neutral);
      materials.add(accent);
      materials.forEach((m) => m.dispose());
      mapTexture.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
    },
  };
}
