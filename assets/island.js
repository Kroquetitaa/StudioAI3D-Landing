/* Faro de Bruma. Maqueta procedural independiente inspirada en las cinco zonas
   del proyecto del faro. No necesita cargar la escena .blend ni usa la API. */

function makeIsland(host, landing = false) {
  const canvas = host.querySelector('canvas'),
    reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2,
    sin = Math.sin,
    cos = Math.cos,
    V = THREE.Vector3,
    clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  let seed = 831,
    rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296,
    pick = a => a[Math.floor(rand() * a.length)];
  const state = {
    spin: landing && !reduce,
    night: false,
    zoom: 1,
    angle: .49,
    elevation: .42,
    panX: 0,
    panY: 0,
    wire: false,
    progress: 1,
    roof: true,
    show: [true, true, true, true, true],
    pause: reduce,
    pan: false,
    light: false
  };
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
  } catch (e) {
    host.classList.add('still');
    return {
      s: state,
      loaded: false,
      reset() {},
      focus() {},
      change() {},
      render() {},
      capture() {
        return host.querySelector('.backup').src;
      }
    };
  }
  const scene = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-6, 6, 6, -6, .05, 95);
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new THREE.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  }
  const root = group(scene),
    parts = state.show.map(() => group(root)),
    [isle, tower, lantern, home, dock] = parts;
  const light = new THREE.DirectionalLight(0xffe6c6, 2.35);
  light.position.set(-7, 12, 6);
  light.castShadow = true;
  Object.assign(light.shadow.camera, {
    left: -7,
    right: 7,
    bottom: -8,
    top: 9,
    near: .1,
    far: 36
  });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.normalBias = .014;
  light.shadow.bias = -.00022;
  const sky = new THREE.HemisphereLight(0xfff9f0, 0x9ca5c5, 1.63),
    rim = new THREE.DirectionalLight(0x9adaff, 1.8);
  rim.position.set(3, 5, -8);
  scene.add(light, sky, rim);
  const materials = new Map(),
    geometries = new Map(),
    cache = (key, f) => {
      if (!geometries.has(key)) geometries.set(key, f());
      return geometries.get(key);
    };
  function material(c) {
    if (typeof c === 'object') return c;
    if (!materials.has(c)) materials.set(c, new THREE.MeshStandardMaterial({
      color: c,
      roughness: .87
    }));
    return materials.get(c);
  }
  const metal = 0x203046,
    iron = 0x152334,
    red = 0xe84a20,
    red2 = 0xad2d1f,
    white = 0xfff0cc,
    wood = 0x82452a,
    timber = 0xbb6a36,
    trim = 0xfedda1,
    green = 0x648936;
  const glow = new THREE.MeshBasicMaterial({
      color: 0xffe282
    }),
    bulb = new THREE.MeshBasicMaterial({
      color: 0xfff6c1
    }),
    foam = new THREE.MeshBasicMaterial({
      color: 0xb4ffff
    });
  function mesh(g, geo, c, x, y, z, sx = 1, sy = 1, sz = 1) {
    const a = new THREE.Mesh(geo, material(c));
    a.castShadow = a.receiveShadow = !a.material.isMeshBasicMaterial;
    a.position.set(x, y, z);
    a.scale.set(sx, sy, sz);
    g.add(a);
    return a;
  }
  const box = (g, c, x, y, z, w, h, d) => mesh(g, cache('box', () => new THREE.BoxGeometry()), c, x, y, z, w, h, d);
  const cyl = (g, c, x, y, z, rt, rb, h, n = 12) => mesh(g, cache([rt, rb, h, n].join(), () => new THREE.CylinderGeometry(rt, rb, h, n)), c, x, y, z);
  const orb = (g, c, x, y, z, a, b = a, d = a, k = 0) => mesh(g, cache('rock' + k, () => new THREE.DodecahedronGeometry(1, k)), c, x, y, z, a, b, d);
  const ring = (g, c, x, y, z, r, w, n = 32) => {
    let o = mesh(g, cache('r' + [r, w, n].join(), () => new THREE.TorusGeometry(r, w, 6, n)), c, x, y, z);
    o.rotation.x = Math.PI / 2;
    return o;
  };
  function post(g, c, a, b, r, n = 7) {
    const x = new V(...a),
      y = new V(...b),
      v = y.clone().sub(x),
      mid = x.add(y).multiplyScalar(.5),
      o = cyl(g, c, ...mid.toArray(), r, r, v.length(), n);
    o.quaternion.setFromUnitVectors(new V(0, 1, 0), v.normalize());
    return o;
  }
  function tris(g, points, colors) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return mesh(g, geo, new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide
    }), 0, 0, 0);
  }
  function surface(g) {
    let p = [],
      c = [];
    return {
      tri(a, b, d, color) {
        p.push(...a, ...b, ...d);
        const rgb = new THREE.Color(color).toArray();
        c.push(...rgb, ...rgb, ...rgb);
      },
      finish() {
        return tris(g, p, c);
      }
    };
  }
  // Cutaway block of sea with individual facets and a band at the waterline.
  const water = surface(isle),
    side = surface(isle),
    N = 96,
    M = 19;
  function rimPoint(a, f, y) {
    let u = sin(a),
      v = cos(a),
      m = Math.pow(Math.abs(u) ** 6 + Math.abs(v) ** 6, -1 / 6);
    return [4.85 * f * m * u, y, 3.97 * f * m * v];
  }
  const seaColors = [0x087b9e, 0x068bab, 0x077796, 0x128ba6, 0x0885a6, 0x0685a7],
    shallow = [0x24b8c2, 0x109da9, 0x159eac, 0x14acb6];
  let last = Array(N).fill([0, 0, 0]);
  for (let j = 1; j <= M; j++) {
    const row = Array.from({
      length: N
    }, (_, i) => rimPoint((i + (j === M ? 0 : rand() * .65)) * TAU / N, (j + (j === M ? 0 : rand() * .5)) / M, j === M ? 0 : rand() * .044));
    for (let i = 0; i < N; i++) {
      const k = (i + 1) % N,
        col = j < M * .78 ? shallow : seaColors;
      water.tri(last[i], row[i], row[k], pick(col));
      if (j > 1) water.tri(last[i], row[k], last[k], pick(col));
    }
    last = row;
  }
  for (let [f, y, col] of [[1, -.052, 0x1db3c7], [1, -.55, 0x086687], [.986, -.64, 0x124262], [.967, -.69, 0x192f4c]]) {
    let row = last.map((p, i) => rimPoint(i * TAU / N, f, y));
    for (let i = 0; i < N; i++) {
      let k = (i + 1) % N;
      side.tri(last[i], row[i], row[k], col);
      side.tri(last[i], row[k], last[k], col);
    }
    last = row;
  }
  water.finish();
  side.finish();
  function ripple(g, x, z, l, w, c = foam) {
    const a = orb(g, c, x, .056 + rand() * .009, z, l, .012, w);
    a.rotation.y = -.09 + rand() * .2;
  }
  for (let i = 0; i < 270; i++) {
    let x = rand() * 9.35 - 4.675,
      z = rand() * 7.68 - 3.84;
    if ((x / 4.83) ** 6 + (z / 3.91) ** 6 > .96) continue;
    ripple(isle, x, z, .025 + rand() ** 3 * .205, .008 + rand() * .016, rand() < .48 ? foam : 0x5dd8e1);
  }
  const land = surface(isle),
    L = 44,
    rocks = [0x585563, 0x76717a, 0x939097, 0x696473, 0x847b76, 0x554f59, 0x45495a],
    grass = [0x87a841, 0x99b743, 0x759d39, 0x91ab3a, 0xb0be44];
  const rad = Array.from({
    length: L
  }, () => .94 + .12 * rand());
  function cliff(i, r, y) {
    let a = i * TAU / L;
    return [sin(a) * 3.63 * rad[i] * r, y, cos(a) * 2.34 * rad[i] * r - .28];
  }
  let prev = Array(L).fill([0, 1.52, -.28]);
  for (let [radius, y, palette] of [[.62, 1.52, grass], [.96, 1.52, grass], [1, 1.37, grass], [1.04, .93, rocks], [1.055, .3, rocks], [1.12, -.1, rocks]]) {
    let row = Array.from({
      length: L
    }, (_, i) => cliff(i, radius, y - (y < 1.5 ? rand() * .16 : 0)));
    for (let i = 0; i < L; i++) {
      const k = (i + 1) % L;
      land.tri(prev[i], row[i], row[k], pick(palette));
      if (radius !== .62) land.tri(prev[i], row[k], prev[k], pick(palette));
    }
    prev = row;
  }
  land.finish();
  function rock(x, y, z, w, h, d) {
    const o = orb(isle, pick(rocks), x, y, z, w, h, d);
    o.rotation.set(rand() * .7, rand() * 3, rand() * .48);
    return o;
  }
  for (let i = 0; i < L; i++) {
    const [x, y, z] = cliff(i, 1.015, .56);
    if (Math.abs(x) < .66 && z > 0) continue;
    const w = .28 + rand() * .44,
      h = .51 + rand() * .45;
    rock(x, y, z, w, h, w * .85);
    if (i % 3 === 0) orb(isle, pick(grass), x * .99, 1.36, z * .99, w * .89, .13, .34);
    for (let j = 0; j < 3; j++) {
      const [x,, z] = cliff(i, 1.09 + rand() * .14, 0);
      let r = .1 + rand() * .38;
      rock(x, .06, z, r, r * (.5 + rand()), r);
      ripple(isle, x, z + r * .86, .29, .047);
      ripple(isle, x + r, z + r * .84, .15, .035);
    }
  }
  for (let [x, z, r] of [[-3.15, 2.38, .47], [-3.61, 2.16, .22], [3.57, 2.29, .34], [3.92, 2.03, .22], [2.65, -2.86, .24], [-1.95, 2.94, .18]]) {
    rock(x, .04, z, r, r * .9, r * .87);
    for (let i = 0; i < 16; i++) {
      let a = rand() * TAU;
      ripple(isle, x + cos(a) * r * 1.1, z + sin(a) * r * .94, .035 + rand() * .08, .03);
    }
  }
  function pine(g, x, z, h) {
    const k = group(g, x, 1.5, z);
    k.rotation.y = rand() * 3;
    cyl(k, wood, 0, .24 * h, 0, .033 * h, .058 * h, h * .49, 7);
    const c = pick([[0x11453b, 0x126052, 0x187660, 0x338455], [0x114135, 0x17604a, 0x296f43, 0x478736], [0x103841, 0x12505a, 0x14625b, 0x1f7960]]);
    for (let j = 0; j < 4; j++) {
      let v = cyl(k, c[j], 0, h * (.34 + .16 * j), 0, 0, h * (.247 - .037 * j), h * (.41 - .012 * j), 8);
      v.rotation.y = j * .44;
    }
  }
  for (let [x, z, h] of [[-2.95, -.57, 1.82], [-2.65, -1.34, 2.58], [-2.96, .21, 1.32], [-2.23, -1.78, 1.51], [-.34, -1.99, 1.97], [.12, -1.68, 1.22], [2.41, -1.54, 2.27], [2.84, -.86, 1.88], [3.09, -.24, 1.28], [2.79, .16, .9], [-2.3, .96, .78]]) pine(isle, x, z, h);
  for (let i = 0; i < 125; i++) {
    let a = rand() * TAU,
      r = .69 + rand() * .26,
      x = sin(a) * 3.6 * r,
      z = cos(a) * 2.31 * r - .26;
    if (Math.abs(x) < .79 && z > 0 || z < .74 && x > 0 && x < 2.55) continue;
    if (i % 3 === 0) {
      let s = .08 + rand() * .22;
      orb(isle, pick([0x518537, 0x789836, 0x4b852c, 0x337044]), x, 1.53 + s * .27, z, s, s * .86, s);
    } else {
      for (let j = 0; j < 3; j++) {
        const b = cyl(isle, pick([0x597922, 0x698524, 0xb3ce45]), x + j * .033, 1.589, z, 0, .037, .13 + rand() * .12, 4);
        b.rotation.z = .47 - j * .49;
      }
      if (i % 2) orb(isle, pick([0xffc326, white, 0xff682d]), x + .03, 1.69, z, .044);
    }
  }
  // Tapered masonry, steps, doors and portholes.
  const tx = -1.24,
    tz = -.35,
    base = group(tower, tx, 1.52, tz),
    top = group(lantern, tx, 1.52, tz);
  for (const [y, r, h, c] of [[.08, 1.02, .16, 0x827668], [.2, .96, .12, 0xb7aa8e], [.31, .89, .12, metal], [.42, .854, .16, white]]) cyl(base, c, 0, y, 0, r, r, h, 32);
  for (let i = 0; i < 5; i++) {
    let r = .817 - .064 * i;
    cyl(base, i % 2 ? red : white, 0, .84 + i * .78, 0, r - .064, r, .782, 40);
  }
  for (let j = 0; j < 11; j++) {
    const a = j * Math.PI / 6;
    const block = box(base, 0xcac0a6, Math.sin(a) * .923, .18, Math.cos(a) * .923, .453, .115, .118);
    block.rotation.y = a;
  }
  for (let i = 0; i < 6; i++) box(tower, i % 2 ? 0xd4c59f : 0xc2b591, tx + i * .21, 1.536, 1.15, .195, .054, .4).rotation.y = rand() * .12;
  for (let i = 0; i < 6; i++) box(tower, 0xd1bb97, i * .245, 1.535, 1.15, .226, .055, .4);
  for (let i = 0; i < 3; i++) {
    box(base, 0xb7a990, 0, .065 + i * .12, 1.3 - i * .132, .68, .13 + i * .12, .25);
    box(tower, 0xd1bb97, 1.22, 1.542, .84 - i * .18, .4, .055, .16);
  }
  const door = group(base, 0, .46, .802);
  box(door, metal, 0, .295, 0, .466, .65, .088);
  box(door, 0x23627c, 0, .282, .048, .327, .573, .04);
  box(door, iron, 0, .643, .023, .55, .084, .156);
  orb(door, trim, .101, .26, .092, .032);
  for (let j = 0; j < 5; j++) {
    let a = [.17, 1.68, 0, 3.14, -1.49][j],
      r = [.71, .626, .572, .634, .603][j],
      h = [1.57, 2.48, 3.18, 2.39, 3.14][j],
      p = group(base, sin(a) * r, h, cos(a) * r);
    p.rotation.y = a;
    p.rotation.x = -.082;
    box(p, metal, 0, 0, 0, .239, .393, .07);
    box(p, glow, 0, 0, .038, .157, .296, .02);
    box(p, metal, 0, 0, .055, .18, .027, .02);
    box(p, white, 0, -.209, 0, .295, .062, .141);
  }
  for (const [y, r, b, h, c] of [[4.39, .585, .502, .114, white], [4.5, .75, .585, .118, metal], [4.61, .91, .76, .116, metal], [4.7, .935, .935, .074, iron], [4.795, .622, .64, .15, red], [5.3, .504, .504, .9, metal], [5.803, .71, .526, .15, iron], [5.905, .71, .71, .085, red2], [6.104, .263, .73, .339, red], [6.32, .08, .28, .13, red2], [6.458, .075, .075, .235, iron], [6.707, .014, .026, .29, metal]]) cyl(top, c, 0, y, 0, r, b, h, 32);
  for (let i = 0; i < 14; i++) {
    let a = i * TAU / 14;
    cyl(top, iron, .867 * sin(a), 4.97, .867 * cos(a), .019, .02, .481, 7);
    post(top, metal, [sin(a) * .496, 4.19, cos(a) * .496], [sin(a) * .824, 4.58, cos(a) * .824], .038);
  }
  for (let j = 0; j < 2; j++) ring(top, iron, 0, 4.959 + j * .237, 0, .866, j ? .027 : .016);
  for (let i = 0; i < 10; i++) {
    let a = i * TAU / 10;
    let panel = box(top, i % 3 ? glow : bulb, .5 * sin(a), 5.337, .5 * cos(a), .282, .643, .032);
    panel.rotation.y = a;
  }
  for (let i = 0; i < 4; i++) ring(top, i === 2 ? 0xd17c22 : metal, 0, [4.984, 5.013, 5.24, 5.666][i], 0, .536, i === 2 ? .013 : .031);
  orb(top, 0xf5ab39, 0, 6.566, 0, .098);
  const flag = surface(top);
  flag.tri([0, 6.81, 0], [.65, 6.69, .06], [0, 6.57, 0], red);
  flag.finish();
  // Keeper's house with removable roof, slates, chimneys and garden.
  const house = group(home, 1.35, 1.52, -.216),
    roof = group(house);
  box(house, 0x928372, 0, .104, 0, 2.13, .207, 1.58);
  box(house, wood, 0, .219, 0, 2.07, .084, 1.52);
  for (let i of [-1, 1]) {
    box(house, white, 0, .713, i * .686, 2, .997, .078);
    box(house, white, i * .95, .713, 0, .095, .99, 1.37);
  }
  box(house, wood, 0, .28, 0, 1.87, .05, 1.39);
  box(house, timber, .59, .488, 0, .46, .106, .76);
  box(house, trim, -.59, .404, -.1, .38, .244, .78);
  for (let i of [-1, 1]) {
    let s = surface(roof);
    s.tri([i, 1.16, -.71], [i, 1.16, .71], [i, 1.87, 0], white);
    s.finish();
    const g = group(roof, 0, 1.536, i * .42);
    g.rotation.x = .718 * i;
    box(g, red2, 0, 0, 0, 2.38, .118, 1.24);
    for (let j = 0; j < 7; j++) for (let k = 0; k < 12; k++) {
      let tile = box(g, pick([0xc24123, 0xe8522c, 0xcf461e, 0xe05a2a]), k * .198 - 1.09, .066, (j * .169 - .499) * i, .196, .054, .184);
      tile.rotation.x = -.111 * i;
    }
    box(g, metal, 0, 0, .599 * i, 2.43, .107, .079);
    for (let j of [-1, 1]) box(g, wood, j * 1.194, 0, 0, .063, .165, 1.278);
  }
  box(roof, red2, 0, 1.954, 0, 2.456, .09, .13);
  box(roof, 0xaf775d, .69, 1.975, -.186, .296, .805, .283);
  box(roof, metal, .69, 2.334, -.186, .37, .11, .364);
  for (let i of [-1, 1]) for (let j of [-1, 1]) box(house, wood, .96 * i, .704, .702 * j, .099, .995, .092);
  box(house, wood, 0, .605, .765, .455, .762, .106);
  box(house, 0x226781, 0, .585, .829, .37, .699, .045);
  orb(house, trim, .124, .58, .86, .032);
  for (let i of [-1, 1]) {
    box(house, 0xbca88e, 0, .08 + (i + 1) * .056, .945 - (i + 1) * .076, .65, .133, .178);
  }
  function windowAt(x, z, a, y = .724) {
    const g = group(house, x, y, z);
    g.rotation.y = a;
    box(g, metal, 0, 0, 0, .365, .507, .08);
    box(g, glow, 0, 0, .049, .289, .425, .025);
    box(g, wood, 0, 0, .072, .026, .434, .023);
    box(g, wood, 0, 0, .078, .297, .029, .026);
    for (let i of [-1, 1]) box(g, 0x215163, i * .254, 0, 0, .129, .477, .079);
    box(g, trim, 0, -.268, .038, .475, .062, .156);
  }
  windowAt(.591, .735, 0);
  windowAt(-.591, .735, 0);
  windowAt(1, 0, Math.PI / 2);
  windowAt(-1, 0, -Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    box(house, 0xf5ebca, 1.22, .215, .96 - i * .418, .078, .471, .075);
    box(house, 0xf5ebca, -1.23, .215, -.61 + i * .404, .077, .47, .079);
  }
  for (let i of [-1, 1]) for (let j of [.187, .356]) box(house, 0xe4c99d, 1.22 * i, j, .15, .062, .05, 1.69);
  for (let i = 0; i < 14; i++) {
    let x = i < 7 ? -.99 + i * .093 : .39 + (i - 7) * .105;
    orb(house, green, x, .173, .906, .139, .168, .168);
    orb(house, pick([red, white, 0xffcb29]), x, .293, .943, .052);
  }
  // Wooden stairs, ropes, moorings and a small fishing boat.
  for (let i = 0; i < 10; i++) {
    let y = 1.5 - i * .132,
      z = 1.93 + i * .086;
    box(dock, 0x7d4631, 0, y - .097, z, .904, .138, .152);
    box(dock, 0xd18c52, 0, y - .019, z, .925, .066, .15);
  }
  for (let s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      cyl(dock, wood, s * .417, 1.614 - j * .58, 1.93 + j * .385, .039, .043, .54, 8);
    }
    post(dock, timber, [s * .417, 1.88, 1.93], [s * .417, .72, 2.7], .036);
  }
  for (let i = 0; i < 9; i++) box(dock, pick([0xb67342, 0xba7945, 0xc58552, 0xa45b33]), 0, .268, 2.59 + i * .146, 1.07, .121, .137);
  for (let i of [-1, 1]) for (let j of [2.67, 3.719]) {
    cyl(dock, wood, i * .506, .25, j, .06, .076, .57, 9);
    cyl(dock, trim, i * .506, .49, j, .072, .073, .063, 9);
  }
  const boat = group(dock, 1.282, .11, 3.011);
  boat.rotation.y = -.23;
  for (let [y, r, c] of [[.031, .305, 0x1e4b66], [.115, .35, red], [.189, .376, white], [.23, .346, wood], [.234, .29, 0x724027]]) {
    const a = cyl(boat, c, 0, y, 0, r, r - .034, .097, 10);
    a.scale.z = 2.15;
  }
  for (let i = -1; i <= 1; i++) box(boat, 0xd7974b, 0, .294, .335 * i, .53, .04, .13);
  post(boat, trim, [.041, .297, -.414], [-.345, .339, .561], .021);
  const buoy = group(dock, -2.16, .1, 3.15);
  cyl(buoy, red, 0, 0, 0, .1, .159, .178);
  cyl(buoy, white, 0, .128, 0, .08, .105, .1);
  cyl(buoy, red, 0, .211, 0, .041, .08, .08);
  cyl(buoy, metal, 0, .331, 0, .014, .014, .2);
  orb(buoy, glow, 0, .435, 0, .033);
  // Distant animated gulls and a soft lens glow.
  const flock = group(isle),
    birds = [];
  for (let [x, y, z, sz] of [[1.23, 6.35, -1.02, 1], [2.12, 6.68, -1.3, .76], [2.73, 6.08, -1.4, .61], [-3.93, 5.75, .65, .69], [-4.45, 6.12, .54, .57]]) {
    let b = group(flock, x, y, z);
    b.scale.setScalar(sz);
    b.rotation.y = .15 + rand() * .45;
    orb(b, white, 0, 0, 0, .047, .051, .157);
    const wings = [-1, 1].map(s => {
      let w = group(b);
      post(w, white, [0, 0, 0], [.177 * s, .117, 0], .028, 5);
      post(w, white, [.17 * s, .117, 0], [.35 * s, .075, -.02], .021, 5);
      return w;
    });
    birds.push({
      b,
      wings,
      x,
      y
    });
  }
  function halo() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    let ctx = c.getContext('2d'),
      g = ctx.createRadialGradient(64, 64, 1, 64, 64, 64);
    [0, .21, .56, 1].forEach((s, i) => g.addColorStop(s, 'rgba(255,173,54,' + [1, .58, .17, 0][i] + ')'));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const o = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: .59,
      depthWrite: false
    }));
    o.scale.setScalar(2.94);
    o.position.set(.35, 5.34, .51);
    top.add(o);
    return o;
  }
  const flare = halo();
  const rayGeo = new THREE.CylinderGeometry(.13, 1.22, 7.36, 30, 1, true);
  rayGeo.translate(0, -3.68, 0);
  rayGeo.rotateZ(Math.PI / 2);
  const rayMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      brightness: {
        value: .055
      }
    },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float brightness;varying vec2 v;void main(){gl_FragColor=vec4(1.,.79,.32,brightness*v.y*v.y);}'
  });
  const beam = new THREE.Mesh(rayGeo, rayMaterial);
  beam.position.y = 5.34;
  top.add(beam);
  // Batch static geometry by zone so an orbit needs very few draw calls.
  function batch(node, exceptions = []) {
    node.updateWorldMatrix(true, true);
    const inv = node.matrixWorld.clone().invert(),
      buckets = [[], []];
    function visit(o) {
      if (exceptions.includes(o)) return;
      if (o.isMesh && o.material.color && !o.material.transparent) buckets[+!!o.material.isMeshBasicMaterial].push(o);else o.children.forEach(visit);
    }
    visit(node);
    buckets.forEach((list, k) => {
      if (!list.length) return;
      let stops = [],
        P = [],
        N = [],
        C = [],
        T = [],
        v = new V(),
        n = new V(),
        m = new THREE.Matrix4(),
        normal = new THREE.Matrix3(),
        color = new THREE.Color();
      // The index buffer is ordered by build time. Each stop adds a whole object.
      for (const o of list) {
        const p = o.getWorldPosition(new V());
        let when = 0;
        if (node === isle) when = o.geometry.attributes.color ? o.geometry.attributes.position.count > 1000 ? .057 : 0 : .075 + .64 * clamp(p.y / 2) + rand() * .235;
        if (node === tower) when = clamp((p.y - 1.42) / 4.59) * .91 + rand() * .067;
        if (node === lantern) when = clamp((p.y - 5.67) / 2.75) * .79 + rand() * .104;
        if (node === home) when = clamp((p.y - 1.52) / 1.16) * .54 + rand() * .17;
        if (node === roof) when = .67 + clamp((p.y - 2.67) / 1.2) * .24 + rand() * .07;
        if (node === dock) when = clamp((p.z - 1.88) / 2) * .82 + rand() * .06;
        if (node === boat || node === buoy) when = 0;
        o.userData.when = when;
      }
      list.sort((a, b) => a.userData.when - b.userData.when);
      for (let o of list) {
        let off = P.length / 3,
          geo = o.geometry,
          att = geo.attributes;
        m.multiplyMatrices(inv, o.matrixWorld);
        normal.getNormalMatrix(m);
        for (let i = 0; i < att.position.count; i++) {
          v.fromBufferAttribute(att.position, i).applyMatrix4(m);
          n.fromBufferAttribute(att.normal, i).applyNormalMatrix(normal);
          P.push(v.x, v.y, v.z);
          N.push(n.x, n.y, n.z);
          if (att.color) color.fromBufferAttribute(att.color, i);else color.copy(o.material.color);
          C.push(color.r, color.g, color.b);
        }
        const idx = geo.index?.array;
        if (idx) {
          for (let i = 0; i < idx.length; i++) T.push(off + idx[i]);
        } else for (let i = 0; i < att.position.count; i++) T.push(off + i);
        stops.push([o.userData.when, T.length]);
        o.removeFromParent();
      }
      const geo = new THREE.BufferGeometry();
      for (let [name, a] of [['position', P], ['normal', N], ['color', C]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
      geo.setIndex(T);
      let o = new THREE.Mesh(geo, k ? new THREE.MeshBasicMaterial({
        vertexColors: true
      }) : new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: .89,
        side: THREE.DoubleSide
      }));
      o.receiveShadow = o.castShadow = !k;
      o.userData.stops = stops;
      node.add(o);
    });
  }
  batch(isle, [flock]);
  batch(tower);
  batch(lantern, [flare, beam]);
  batch(home, [roof]);
  batch(roof);
  batch(dock, [boat, buoy]);
  batch(boat);
  batch(buoy);
  const labels = Array.from(host.querySelectorAll('[data-anchor]')).map(el => ({
    el,
    point: new V(...el.dataset.anchor.split(',').map(Number)),
    zone: +el.dataset.zone
  }));
  // Una copia ligera de la malla, visible solo en las partes pendientes de obra.
  const plans = [];
  function drawPlan() {
    if (!landing) return;
    if (state.progress < 1 && !plans.length) {
      root.updateMatrixWorld(true);
      const ink = new THREE.MeshBasicMaterial({ color:0x81b3ff, transparent:true, opacity:.095, wireframe:true, depthWrite:false });
      for (const part of [tower, lantern, home, dock]) part.traverse(obj => {
        if (!obj.userData.stops) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", obj.geometry.attributes.position);
        geo.setIndex(obj.geometry.index);
        const lines = new THREE.Mesh(geo, ink);
        lines.matrixAutoUpdate = false;
        lines.matrix.copy(obj.matrixWorld);
        scene.add(lines);
        plans.push([obj, lines]);
      });
    }
    for (const [obj,lines] of plans) {
      const count = obj.geometry.drawRange.count;
      lines.visible = state.progress < 1 && count < obj.geometry.index.count;
      if (lines.visible) lines.geometry.setDrawRange(count, obj.geometry.index.count - count);
    }
  }
  let w = 0,
    h = 0,
    sceneTime = 0,
    active = true,
    changed = true,
    lastTime = 0;
  function resize() {
    w = host.clientWidth;
    h = host.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, 2050 / Math.max(w, h)));
    renderer.setSize(w, h, false);
    changed = true;
  }
  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    lastTime = 0;
  }).observe(host);
  function change() {
    sky.intensity = state.night ? .67 : 1.63;
    rim.intensity = state.night ? 1.54 : 1.8;
    light.intensity = state.night ? 1 : 2.35;
    light.color.setHex(state.night ? 0x749fff : 0xffe6c6);
    sky.color.setHex(state.night ? 0x5589ed : 0xfff9f0);
    rim.color.setHex(state.night ? 0x486bff : 0x9adaff);
    flare.material.opacity = state.night ? .97 : .56;
    rayMaterial.uniforms.brightness.value = state.night || state.light ? .22 : .055;
    host.classList.toggle('night', state.night);
    host.classList.toggle('wired', state.wire);
    parts.forEach((p, i) => {
      let v = clamp((state.progress - [0, .18, .51, .36, .71][i]) / [.26, .36, .235, .31, .29][i]);
      p.visible = state.show[i] && v > 0;
      p.traverse(o => {
        const stops = o.userData.stops;
        if (!stops) return;
        let lo = 0,
          hi = stops.length;
        while (lo < hi) {
          const mid = lo + hi >> 1;
          if (stops[mid][0] <= v) lo = mid + 1;else hi = mid;
        }
        o.geometry.setDrawRange(0, lo ? stops[lo - 1][1] : 0);
      });
      p.traverse(o => {
        if (o.isMesh && !o.material.transparent) o.material.wireframe = state.wire;
      });
    });
    drawPlan();
    roof.visible = state.roof;
    boat.visible = state.progress > .948;
    buoy.visible = state.progress > .918;
    flock.visible = state.progress > .87;
    beam.visible = flare.visible = state.progress > .69;
    renderer.shadowMap.needsUpdate = true;
    changed = true;
  }
  // Visita guiada. Comparte las mallas, luces y el contexto WebGL de portada.
  const trail = [
    { at:[0,1.04,3.8], yaw:.07, pitch:.47, lens:77 },
    { at:[-.45,2.1,1.48], yaw:-.95, pitch:.23, lens:78 },
    { at:[3.7,4.23,2.5], yaw:1.04, pitch:.06, lens:74 },
    { at:[-3.14,7.42,-1.5], yaw:-2.40, pitch:-.24, lens:72 }
  ];
  const eye = new THREE.PerspectiveCamera(73,1,.022,90);
  const horizon = group(scene);
  horizon.visible = false;
  let stars;
  function landscape() {
    // Solo se necesita al entrar por primera vez en la visita.
    const skyPoints = new THREE.BufferGeometry(), positions = [];
    for (let i=0; i<1280; i++) {
      const t=rand()*TAU,y=rand(),r=Math.sqrt(1-y*y);
      positions.push(r*60*sin(t),60*y,r*60*cos(t));
    }
    skyPoints.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    stars=new THREE.Points(skyPoints,new THREE.PointsMaterial({color:0xd9e8ff,size:1.45,sizeAttenuation:false,fog:false,transparent:true,opacity:.8}));
    horizon.add(stars);
    const waterPlane = new THREE.PlaneGeometry(134,134,85,85);
    waterPlane.rotateX(-Math.PI / 2);
    const pos = waterPlane.attributes.position;
    for (let i=0; i<pos.count; i++) pos.setY(i, -.09 + rand()*.07);
    waterPlane.computeVertexNormals();
    horizon.add(new THREE.Mesh(waterPlane, new THREE.MeshStandardMaterial({color:0x088fad,roughness:.7,flatShading:true})));
    const ridges = new THREE.BufferGeometry(), vertices = [], indices = [];
    for (let i=0; i<=80; i++) {
      const t = TAU*i/80;
      const r = 30 + 6*sin(3*t) + 2*cos(9*t);
      const h = Math.pow(.5 + .5*sin(5*t),1.6) * (1.7 + 4*rand()) + .2;
      vertices.push(r*sin(t),-1,r*cos(t), (r+6)*sin(t),h,(r+6)*cos(t));
      if(i) indices.push(2*i-2,2*i,2*i+1, 2*i+1,2*i-1,2*i-2);
    }
    ridges.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    ridges.setIndex(indices);
    ridges.computeVertexNormals();
    horizon.add(new THREE.Mesh(ridges,new THREE.MeshStandardMaterial({color:0x52788c,side:THREE.DoubleSide,flatShading:true})));
  }
  const mist = new THREE.FogExp2(0xc8e8f4, .031);
  function visit(index) {
    if (index == null) {
      state.walk = null;
      horizon.visible = false;
      scene.fog = null;
    } else {
      if (!horizon.children.length) landscape();
      state.walk = { index, ...trail[index] };
      horizon.visible = true;
      scene.fog = mist;
    }
    resize();
    change();
    render();
  }
  function look(dx,dy) {
    const v = state.walk;
    v.yaw += dx;
    v.pitch = clamp(v.pitch+dy,-1.45,1.45);
    changed = true;
  }
  function renderView() {
    const v = state.walk;
    if (!v) return renderer.render(scene,cam);
    stars.visible=state.night;
    eye.position.set(...v.at);
    const heading=Math.atan2(eye.position.x-tx,eye.position.z-tz);
    flare.position.set(.56*sin(heading),5.337,.56*cos(heading));
    flare.material.opacity=v.index===3?(state.night ? .46:.19):(state.night ? .94:.52);
    eye.rotation.set(v.pitch,v.yaw,0,'YXZ');
    eye.aspect=w/h;
    eye.fov=v.lens+(eye.aspect<1?8:0);
    eye.updateProjectionMatrix();
    mist.color.setHex(state.night ? 0x152940 : 0xc3e6ee);
    renderer.render(scene,eye);
  }

  function render() {
    if (!w || !h) return;
    const a = state.angle + (state.spin ? .235 * sin(sceneTime * .27) : 0),
      e = state.elevation;
    const d = Math.max(landing ? 11.8 : 12.45, (landing ? 12.4 : 13.05) * h / w) / state.zoom;
    const y = 2.85 + 1.12 * (.42 - e) * 3.2;
    const target = new V(0, y, 0);
    cam.position.set(30 * sin(a) * cos(e), y + 30 * sin(e), 30 * cos(a) * cos(e));
    cam.lookAt(target);
    let dy = state.panY * d,
      dx = state.panX * d;
    Object.assign(cam, {
      top: d / 2 + dy,
      bottom: -d / 2 + dy,
      left: -d * w / h / 2 + dx,
      right: d * w / h / 2 + dx
    });
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    boat.position.y = .12 + .032 * sin(1.43 * sceneTime);
    boat.rotation.z = .048 * sin(sceneTime * 1.32);
    buoy.position.y = .13 + .041 * sin(2.32 * sceneTime);
    beam.rotation.y = -.18 + sceneTime * .79;
    flare.position.set(.6 * sin(a), 5.337, .6 * cos(a));
    birds.forEach(({
      b,
      wings,
      x,
      y
    }, i) => {
      b.position.x = x + .28 * sin(.5 * sceneTime + i);
      b.position.y = y + .083 * sin(1.23 * sceneTime + i);
      wings.forEach((u, j) => u.rotation.z = (j ? 1 : -1) * .28 * sin(3 * sceneTime + i));
    });
    renderView();
    for (let {
      el,
      point,
      zone
    } of labels) {
      if (state.walk) continue;
      const cursor = point.clone();
      const p = state.progress;
      if (landing && p < 1) {
        // Trayectorias en coordenadas 3D para mantener cada cursor sobre su zona al girar.
        const shift = sin(p * 38 + zone), sweep = cos(p * 21 - zone);
        if (zone === 1) cursor.set(-1.90 + .42*shift, 2.98 + clamp((p-.18)/.55)*5.01, .10+.4*sweep);
        if (zone === 3) cursor.set(2.16 + .53*shift, 1.65 + 1.98*clamp((p-.32)/.34), .18 + .6*sweep);
        if (zone === 0) {
          const path = clamp((p-.54)*3.1);
          cursor.set(-2.39 + 2.61*path + .38*shift, .49 + .77*(1-path), 1.64 + 2*path + .23*sweep);
        }
        cursor.lerp(point,clamp((p-.93)/.07));
      }
      let v = cursor.project(cam);
      el.style.left = (.5 + v.x * .5) * w + 'px';
      el.style.top = (.5 - v.y * .5) * h + 'px';
      el.hidden = landing ? false : !parts[zone].visible || state.progress < (zone === 1 ? .35 : zone === 3 ? .50 : .18) || state.zoom > 1.45;
    }
    if (!landing && host.dataset.az !== String(a)) {
      host.dataset.az = String(a);
      host.dispatchEvent(new CustomEvent("angle"));
    }
    changed = false;
  }
  function tick(t) {
    requestAnimationFrame(tick);
    if (!active || state.hidden || document.hidden) return;
    if (!changed && (state.pause || t - lastTime < (landing ? 32 : 40))) return;
    if (!state.pause) sceneTime += Math.min(.075, (t - lastTime) * .001);
    lastTime = t;
    render();
  }
  function reset() {
    Object.assign(state, {
      angle: .49,
      elevation: .42,
      panX: 0,
      panY: 0,
      zoom: 1,
      pan: false
    });
    changed = true;
  }
  function focus(i) {
    if (i === 0) {
      reset();
      return;
    }
    Object.assign(state, {
      spin: false,
      angle: .39,
      elevation: .32,
      zoom: 1.69,
      panX: 0,
      panY: 0
    });
    const p = [[0, 3, 0], [-1.24, 4.1, -.35], [-1.24, 6.35, -.35], [1.35, 2.34, -.21], [.4, 1.01, 2.71]][i];
    render();
    let v = new V(...p).project(cam);
    state.panX = v.x * .5 * w / h;
    state.panY = v.y * .5;
    changed = true;
  }
  let drag;
  canvas.addEventListener('pointerdown', e => {
    drag = {
      x: e.clientX,
      y: e.clientY,
      pan: e.button === 2 || state.pan || e.shiftKey
    };
    canvas.setPointerCapture(e.pointerId);
    if (state.spin) state.angle += .235 * sin(sceneTime * .27);
    state.spin = false;
    host.dispatchEvent(new CustomEvent('orbit'));
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (state.walk) return look(x * .006,y * .006);
    if (drag.pan) {
      state.panX = clamp(state.panX - x / h, -.8, .8);
      state.panY = clamp(state.panY + y / h, -.8, .8);
    } else {
      state.angle -= x * .008;
      state.elevation = clamp(state.elevation + y * .006, .06, 1.56);
    }
    changed = true;
  });
  canvas.addEventListener('lostpointercapture', () => drag = null);
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.addEventListener('wheel', e => {
    if (landing) return;
    e.preventDefault();
    state.zoom = clamp(state.zoom * Math.exp(-e.deltaY * .0012), .55, 3.7);
    changed = true;
  }, {
    passive: false
  });
  canvas.addEventListener('keydown', e => {
    if (state.walk && e.key === 'Home') { e.preventDefault(); return visit(state.walk.index); }
    if (e.key.startsWith('Arrow')) {
      if (state.walk) {
        e.preventDefault();
        return look(e.key === 'ArrowRight' ? -.14 : e.key === 'ArrowLeft' ? .14 : 0, e.key === 'ArrowUp' ? .11 : e.key === 'ArrowDown' ? -.11 : 0);
      }
      e.preventDefault();
      state.angle += e.key === 'ArrowRight' ? .2 : e.key === 'ArrowLeft' ? -.2 : 0;
      state.elevation = clamp(state.elevation + (e.key === 'ArrowUp' ? .12 : e.key === 'ArrowDown' ? -.12 : 0), .06, 1.56);
      changed = true;
    } else if (e.key === 'Home') reset();
  });
  resize();
  change();
  render();
  host.classList.add('rendered');
  requestAnimationFrame(tick);
  return {
    s: state,
    loaded: true,
    scene, eye,
    visit,
    change,
    reset,
    focus,
    render,
    capture() {
      render();
      return canvas.toDataURL('image/png');
    }
  };
}
