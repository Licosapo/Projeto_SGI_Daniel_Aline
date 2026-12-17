import * as THREE from 'https://esm.sh/three@0.160.0';
import { OrbitControls } from 'https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'https://esm.sh/three@0.160.0/examples/jsm/environments/RoomEnvironment.js';

// HTML ELEMENTS
const modelContainer = document.getElementById('model-3d-container');
const statusEl = document.getElementById('model-3d-status');
const hotspotLayer = document.getElementById('hotspot-layer');
const hotspotCard = document.getElementById('hotspot-card');
const hotspotTitle = document.getElementById('hotspot-title');
const hotspotBody = document.getElementById('hotspot-body');
const hotspotClose = document.getElementById('hotspot-close');
const rideHud = document.getElementById('ride-hud');

// SELECTED PRODUCT
const params = new URLSearchParams(window.location.search);
const modelKey = params.get('model') || 'metro-one';

const modelPaths = {
  'metro-one': '../models/metro-one.glb',
  'metro-plus': '../models/metro-plus.glb',
  'metro-max': '../models/metro-max.glb'
};

const COLOUR_PRESETS = [
  { id: 'original', label: 'Original', hex: null, swatch: 'linear-gradient(135deg, #2b3532 50%, #e5e7eb 50%)' },
  { id: 'charcoal', label: 'Charcoal', hex: '#23282d', swatch: '#23282d' },
  { id: 'forest', label: 'Forest Green', hex: '#184235', swatch: '#184235' },
  { id: 'amber', label: 'Sunset Amber', hex: '#e58e1a', swatch: '#e58e1a' },
  { id: 'arctic', label: 'Arctic White', hex: '#e6eaec', swatch: '#e6eaec' },
  { id: 'cobalt', label: 'Cobalt Blue', hex: '#23599c', swatch: '#23599c' },
  { id: 'crimson', label: 'Crimson Red', hex: '#b82828', swatch: '#b82828' }
];

// THREE.JS STATE
let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let clock = null;
let pmremGenerator = null;
let envRT = null;

let loaded = false;
let loading = false;
let animationId = null;
let scooterRoot = null;

// RIG HANDLES
const rig = {
  rearWheel: null,
  frontWheel: null,
  steering: null,
  steeringBaseQuat: new THREE.Quaternion(),
  steeringAxis: new THREE.Vector3(0, 1, 0),
  stemFold: null,
  stemFoldAxis: 'x', // 'x' for rigged GLBs, 'z' for metro-plus
  stemFoldBaseAngle: 0,
  stemFoldMaxAngle: 1.39,
  headlightMats: [],
  taillightMats: [],
  paintTargets: [], // { material, originalColor, role: 'primary'|'accent' }
  headlightSpot: null,
  headlightTarget: null,
  headlightGlow: null,
  taillightGlow: null,
  baseRootY: 0,
  wheelRadiusWorld: 0.25,
  hotspots: [] // { id, title, body, localPoint, anchorObj, el, cameraOffset }
};

// SCENE LIGHTS & ENVIRONMENTS
const sceneRefs = {
  hemiLight: null,
  keyLight: null,
  rimLight: null,
  studioGroup: null,
  urbanGroup: null,
  nightGroup: null,
  roadDashes: []
};

// INTERACTIVE STATE
const state = {
  colourIndex: 0,
  folded: false,
  foldProgress: 0, // 0 = unfolded, 1 = folded
  riding: false,
  rideIntensity: 0,
  steerDeg: 0,
  currentSteerRad: 0,
  lightsOn: false,
  environment: 'studio', // 'studio' | 'urban' | 'night'
  hotspotsVisible: false,
  activeHotspotId: null,
  cameraAnim: null // { startPos, endPos, startTarget, endTarget, t, duration }
};

const DEFAULT_CAMERA_POS = new THREE.Vector3(3.6, 2.0, 4.3);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 0.85, 0);

const CAMERA_PRESETS = {
  'three-quarter': { pos: new THREE.Vector3(3.6, 2.0, 4.3), target: new THREE.Vector3(0, 0.85, 0) },
  side: { pos: new THREE.Vector3(0, 1.15, 5.2), target: new THREE.Vector3(0, 0.9, 0) },
  front: { pos: new THREE.Vector3(4.9, 1.35, 0), target: new THREE.Vector3(0.2, 0.95, 0) },
  top: { pos: new THREE.Vector3(0.01, 5.4, 0.45), target: new THREE.Vector3(0, 0.4, 0) },
  cockpit: { pos: new THREE.Vector3(-0.35, 2.35, 0.95), target: new THREE.Vector3(0.65, 1.65, 0) }
};

// HELPERS
function normName(name) {
  return (name || '').toLowerCase().replace(/[\s_.]/g, '');
}

function countMeshes(root) {
  let count = 0;
  root.traverse((obj) => {
    if (obj.isMesh) count += 1;
  });
  return count;
}

function resizeViewer() {
  if (!renderer || !camera || !modelContainer) return;
  const width = modelContainer.clientWidth;
  const height = modelContainer.clientHeight;
  if (!width || !height) return;

  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function animateCameraTo(targetPos, targetLookAt, duration = 0.7) {
  if (!camera || !controls) return;
  state.cameraAnim = {
    startPos: camera.position.clone(),
    endPos: targetPos.clone(),
    startTarget: controls.target.clone(),
    endTarget: targetLookAt.clone(),
    t: 0,
    duration
  };
}

// BUILD ENVIRONMENTS
function buildEnvironments() {
  // 1. STUDIO
  const studioGroup = new THREE.Group();

  const plinthGeo = new THREE.CylinderGeometry(2.35, 2.5, 0.08, 64);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xd1d7ce,
    roughness: 0.75,
    metalness: 0.05
  });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = -0.04;
  plinth.receiveShadow = true;
  studioGroup.add(plinth);

  const ringGeo = new THREE.RingGeometry(2.28, 2.34, 64);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x162923,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.002;
  studioGroup.add(ring);

  const studioShadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.ShadowMaterial({ opacity: 0.18 })
  );
  studioShadowPlane.rotation.x = -Math.PI / 2;
  studioShadowPlane.position.y = 0.001;
  studioShadowPlane.receiveShadow = true;
  studioGroup.add(studioShadowPlane);

  scene.add(studioGroup);
  sceneRefs.studioGroup = studioGroup;

  // 2. URBAN BIKE LANE
  const urbanGroup = new THREE.Group();
  urbanGroup.visible = false;

  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 16),
    new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.88, metalness: 0.04 })
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.receiveShadow = true;
  urbanGroup.add(asphalt);

  // Green bike-lane strip
  const laneStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x265947, roughness: 0.85, metalness: 0.05 })
  );
  laneStrip.rotation.x = -Math.PI / 2;
  laneStrip.position.y = 0.002;
  laneStrip.receiveShadow = true;
  urbanGroup.add(laneStrip);

  // Curb edges
  const curbGeo = new THREE.BoxGeometry(46, 0.08, 0.25);
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xc2c7c0, roughness: 0.8 });
  const curbLeft = new THREE.Mesh(curbGeo, curbMat);
  curbLeft.position.set(0, 0.04, -1.45);
  curbLeft.receiveShadow = true;
  urbanGroup.add(curbLeft);

  const curbRight = new THREE.Mesh(curbGeo, curbMat);
  curbRight.position.set(0, 0.04, 1.45);
  curbRight.receiveShadow = true;
  urbanGroup.add(curbRight);

  // Animated dashed lane markings
  const dashGeo = new THREE.PlaneGeometry(1.1, 0.08);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf4f6f2 });
  for (let i = -8; i <= 8; i++) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(i * 2.5, 0.004, 0.85);
    urbanGroup.add(dash);
    sceneRefs.roadDashes.push(dash);
  }

  scene.add(urbanGroup);
  sceneRefs.urbanGroup = urbanGroup;

  // 3. NIGHT STREET
  const nightGroup = new THREE.Group();
  nightGroup.visible = false;

  const nightAsphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 20),
    new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.42, metalness: 0.2 })
  );
  nightAsphalt.rotation.x = -Math.PI / 2;
  nightAsphalt.receiveShadow = true;
  nightGroup.add(nightAsphalt);

  const nightLineMat = new THREE.MeshBasicMaterial({ color: 0x4b5c6e });
  for (let i = -8; i <= 8; i++) {
    const dash = new THREE.Mesh(dashGeo, nightLineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(i * 2.5, 0.003, 0.85);
    nightGroup.add(dash);
    sceneRefs.roadDashes.push(dash);
  }

  scene.add(nightGroup);
  sceneRefs.nightGroup = nightGroup;
}

function applyEnvironment(envName) {
  state.environment = envName;
  if (!scene) return;

  sceneRefs.studioGroup.visible = envName === 'studio';
  sceneRefs.urbanGroup.visible = envName === 'urban';
  sceneRefs.nightGroup.visible = envName === 'night';

  if (envName === 'studio') {
    scene.background = new THREE.Color('#dbe0d8');
    scene.fog = null;
    sceneRefs.hemiLight.intensity = 1.6;
    sceneRefs.hemiLight.color.setHex(0xffffff);
    sceneRefs.hemiLight.groundColor.setHex(0x888e86);
    sceneRefs.keyLight.intensity = 2.0;
    sceneRefs.keyLight.color.setHex(0xffffff);
    sceneRefs.rimLight.intensity = 0.8;
    scene.environmentIntensity = 0.85;
  } else if (envName === 'urban') {
    scene.background = new THREE.Color('#d9e5ee');
    scene.fog = new THREE.Fog('#d9e5ee', 10, 26);
    sceneRefs.hemiLight.intensity = 1.75;
    sceneRefs.hemiLight.color.setHex(0xf4f9ff);
    sceneRefs.hemiLight.groundColor.setHex(0x555d59);
    sceneRefs.keyLight.intensity = 2.3;
    sceneRefs.keyLight.color.setHex(0xfff8ed);
    sceneRefs.rimLight.intensity = 0.9;
    scene.environmentIntensity = 0.9;
  } else if (envName === 'night') {
    scene.background = new THREE.Color('#0c131d');
    scene.fog = new THREE.Fog('#0c131d', 7, 22);
    sceneRefs.hemiLight.intensity = 0.45;
    sceneRefs.hemiLight.color.setHex(0x6482a8);
    sceneRefs.hemiLight.groundColor.setHex(0x11151c);
    sceneRefs.keyLight.intensity = 0.75;
    sceneRefs.keyLight.color.setHex(0x9bb8e8);
    sceneRefs.rimLight.intensity = 1.25;
    scene.environmentIntensity = 0.35;
    if (!state.lightsOn) {
      setLights(true);
    }
  }
}

// COLLECT MATERIALS & RIGGING
function classifyMaterials(root) {
  const seen = new Set();
  rig.paintTargets = [];
  rig.headlightMats = [];
  rig.taillightMats = [];

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const objNorm = normName(obj.name);

    mats.forEach((mat) => {
      if (!mat || seen.has(mat.uuid)) return;
      seen.add(mat.uuid);
      const matName = (mat.name || '').toLowerCase();

      // Headlight lens
      if (matName.includes('farol') || matName.includes('vidro') || objNorm.includes('farol|lente')) {
        rig.headlightMats.push(mat);
        return;
      }

      // Taillight
      if (matName.includes('luz traseira') || objNorm.includes('lanterna') || objNorm.includes('luzvermelha')) {
        rig.taillightMats.push(mat);
        return;
      }

      // Non-paintable functional parts
      const isNonPaint =
        matName.includes('pneu') ||
        matName.includes('borracha') ||
        matName.includes('antiderrapante') ||
        matName.includes('disco') ||
        matName.includes('ecrã') ||
        matName.includes('refletor') ||
        objNorm.includes('pneu') ||
        objNorm.includes('tapete') ||
        objNorm.includes('disco') ||
        objNorm.includes('ecrã') ||
        objNorm.includes('visor') ||
        objNorm.includes('refletor') ||
        objNorm.includes('punho');

      if (isNonPaint) return;

      // Primary vs accent
      const isAccent =
        matName.includes('detalhes') ||
        matName.includes('amarelo.001') ||
        matName.includes('amarelo claro') ||
        matName.includes('alumínio acetinado.004') ||
        matName.includes('alumínio acetinado.005') ||
        matName.includes('alumínio acetinado.006') ||
        matName.includes('alumínio acetinado.007');

      const isPrimary =
        matName.includes('grafite') ||
        matName.includes('amarelo') ||
        matName.includes('alumínio') ||
        matName.includes('preto acetinado') ||
        matName === 'material';

      if (isPrimary || isAccent) {
        rig.paintTargets.push({
          material: mat,
          originalColor: mat.color.clone(),
          role: isAccent ? 'accent' : 'primary'
        });
      }
    });
  });
}

function findNodeByPrefix(root, prefix) {
  const target = normName(prefix);
  let match = null;
  root.traverse((obj) => {
    if (!match && normName(obj.name).startsWith(target)) {
      match = obj;
    }
  });
  return match;
}

function findPrimarySteeringNode(root) {
  const target = normName('03 | DIRECAO_VIRAR_GUIADOR_E_RODA');
  let best = null;
  let bestScore = -1;
  root.traverse((obj) => {
    if (!normName(obj.name).startsWith(target)) return;
    let score = obj.children.length;
    obj.children.forEach((c) => {
      const cn = normName(c.name);
      if (cn.includes('rodadianteira') || cn.includes('guiador') || cn.includes('coluna')) {
        score += 100;
      }
    });
    if (score > bestScore) {
      bestScore = score;
      best = obj;
    }
  });
  return best;
}

function setupRigHierarchical(root) {
  root.updateMatrixWorld(true);

  // Metro One & Metro Max share the rigged Blender hierarchy
  const scooterNode =
    findNodeByPrefix(root, 'Metro One | ROOT') ||
    findNodeByPrefix(root, 'Metro Max | ROOT') ||
    findNodeByPrefix(root, '00 | TROTINETA_ROOT') ||
    root;

  rig.rearWheel = findNodeByPrefix(scooterNode, '02 | RODA_TRASEIRA') || findNodeByPrefix(root, '02 | RODA_TRASEIRA');
  rig.steering = findPrimarySteeringNode(scooterNode) || findPrimarySteeringNode(root);
  rig.frontWheel = rig.steering
    ? findNodeByPrefix(rig.steering, '04 | RODA_DIANTEIRA')
    : findNodeByPrefix(root, '04 | RODA_DIANTEIRA');

  if (rig.steering) {
    rig.steeringBaseQuat.copy(rig.steering.quaternion);
    rig.steeringAxis.set(0, 1, 0);

    // Create fold pivot at the lower clamp (local y ≈ 0.056)
    const foldPivot = new THREE.Group();
    foldPivot.name = 'StemFoldPivot';
    foldPivot.position.set(0, 0.056, 0);
    rig.steering.add(foldPivot);
    rig.steering.updateMatrixWorld(true);

    const childrenToFold = [];
    rig.steering.children.forEach((child) => {
      if (child === foldPivot) return;
      const n = normName(child.name);
      if (
        n.includes('coluna') ||
        n.includes('guiador') ||
        n.includes('farol') ||
        n.includes('acelerador') ||
        n.includes('travão|manete')
      ) {
        childrenToFold.push(child);
      }
    });

    childrenToFold.forEach((child) => foldPivot.attach(child));
    rig.stemFold = foldPivot;
    rig.stemFoldAxis = 'x';
    rig.stemFoldBaseAngle = foldPivot.rotation.x;
    rig.stemFoldMaxAngle = 1.39;

    // Attach front fork reflectors in metro-one.glb if present outside root
    const extraForkParts = [];
    root.traverse((obj) => {
      if (obj.parent === root && normName(obj.name).startsWith('metaldetras2')) {
        const box = new THREE.Box3().setFromObject(obj);
        const c = box.getCenter(new THREE.Vector3());
        if (c.x > 0.4) {
          extraForkParts.push(obj);
        }
      }
    });
    extraForkParts.forEach((p) => rig.steering.attach(p));
  }
}

function setupRigMetroPlus(root) {
  // Metro Plus has flat nodes at scene root; build exact Three.js pivots
  root.updateMatrixWorld(true);

  const rearTire = findNodeByPrefix(root, 'Roda traseira | pneu');
  const frontTire = findNodeByPrefix(root, 'Roda dianteira | pneu');
  const stemFairing = findNodeByPrefix(root, 'Direção | carenagem amarela');
  const stemTopJoin = findNodeByPrefix(root, 'Direção | junção superior');

  const rearCenter = rearTire
    ? new THREE.Box3().setFromObject(rearTire).getCenter(new THREE.Vector3())
    : new THREE.Vector3(-1.102, 0.405, 0);
  const frontCenter = frontTire
    ? new THREE.Box3().setFromObject(frontTire).getCenter(new THREE.Vector3())
    : new THREE.Vector3(0.741, 0.405, 0);

  const rearWheelPivot = new THREE.Group();
  rearWheelPivot.name = 'RearWheelPivot';
  rearWheelPivot.position.copy(rearCenter);
  root.add(rearWheelPivot);

  const frontWheelPivot = new THREE.Group();
  frontWheelPivot.name = 'FrontWheelPivot';
  frontWheelPivot.position.copy(frontCenter);
  root.add(frontWheelPivot);

  const steerOrigin = stemFairing
    ? new THREE.Box3().setFromObject(stemFairing).getCenter(new THREE.Vector3())
    : new THREE.Vector3(0.635, 1.055, 0);

  const steeringPivot = new THREE.Group();
  steeringPivot.name = 'SteeringPivot';
  steeringPivot.position.copy(steerOrigin);
  // Match ~13.5 deg rake of Metro Plus steering column
  steeringPivot.rotation.z = 0.236;
  root.add(steeringPivot);

  const foldWorldPos = stemTopJoin
    ? new THREE.Box3().setFromObject(stemTopJoin).getCenter(new THREE.Vector3())
    : new THREE.Vector3(0.61, 1.2, 0);
  const stemFoldPivot = new THREE.Group();
  stemFoldPivot.name = 'StemFoldPivot';
  stemFoldPivot.position.copy(foldWorldPos);
  root.add(stemFoldPivot);
  root.updateMatrixWorld(true);
  steeringPivot.attach(stemFoldPivot);
  root.updateMatrixWorld(true);

  const rearNodes = [];
  const frontWheelNodes = [];
  const steeringFixedNodes = [];
  const foldNodes = [];

  root.children.forEach((child) => {
    if (
      child === rearWheelPivot ||
      child === frontWheelPivot ||
      child === steeringPivot
    ) {
      return;
    }
    const nn = normName(child.name);
    if (nn.startsWith('rodatraseira|')) {
      rearNodes.push(child);
    } else if (nn.startsWith('rodadianteira|')) {
      frontWheelNodes.push(child);
    } else if (
      nn.startsWith('direção|coluna') ||
      nn.startsWith('guiador|')
    ) {
      foldNodes.push(child);
    } else if (
      nn.startsWith('direção|') ||
      nn.startsWith('farol|') ||
      nn.startsWith('forquilhadianteira|') ||
      nn.startsWith('guarda-lamasdianteiro') ||
      nn.includes('pinçadianteira') ||
      nn.startsWith('plataforma|refletorlateral1') ||
      nn.startsWith('cabotravãodianteiro')
    ) {
      steeringFixedNodes.push(child);
    }
  });

  rearNodes.forEach((n) => rearWheelPivot.attach(n));
  frontWheelNodes.forEach((n) => frontWheelPivot.attach(n));
  steeringFixedNodes.forEach((n) => steeringPivot.attach(n));
  steeringPivot.attach(frontWheelPivot);
  foldNodes.forEach((n) => stemFoldPivot.attach(n));

  rig.rearWheel = rearWheelPivot;
  rig.frontWheel = frontWheelPivot;
  rig.steering = steeringPivot;
  rig.steeringBaseQuat.copy(steeringPivot.quaternion);
  rig.steeringAxis.set(0, 1, 0);
  rig.stemFold = stemFoldPivot;
  rig.stemFoldAxis = 'z';
  rig.stemFoldBaseAngle = stemFoldPivot.rotation.z;
  rig.stemFoldMaxAngle = 1.45;
}

function attachSceneLightsToScooter() {
  if (!scooterRoot) return;

  // Locate headlight & taillight world positions after normalization
  let headObj = null;
  let tailObj = null;
  scooterRoot.traverse((obj) => {
    const n = normName(obj.name);
    if (!headObj && (n.includes('farol|lente') || n.includes('farol|corpo'))) headObj = obj;
    if (!tailObj && (n.includes('lanterna') || n.includes('luzvermelha'))) tailObj = obj;
  });

  if (headObj) {
    const headPos = new THREE.Box3().setFromObject(headObj).getCenter(new THREE.Vector3());
    const spot = new THREE.SpotLight(0xfff6dd, 0, 14, Math.PI / 4.2, 0.65, 1.0);
    spot.position.copy(headPos);
    const target = new THREE.Object3D();
    target.position.set(headPos.x + 2.8, 0, headPos.z);
    (rig.steering || scooterRoot).attach(spot);
    (rig.steering || scooterRoot).attach(target);
    spot.target = target;
    rig.headlightSpot = spot;
    rig.headlightTarget = target;
  }

  if (tailObj) {
    const tailPos = new THREE.Box3().setFromObject(tailObj).getCenter(new THREE.Vector3());
    const point = new THREE.PointLight(0xff2211, 0, 2.5, 2);
    point.position.set(tailPos.x - 0.1, tailPos.y, tailPos.z);
    scooterRoot.attach(point);
    rig.taillightGlow = point;
  }
}

function setupHotspots() {
  if (!hotspotLayer || !scooterRoot) return;
  hotspotLayer.innerHTML = '';
  rig.hotspots = [];

  const specs = window.scoot3dProduct ? window.scoot3dProduct.scooter : null;
  const motorText = specs ? specs.motor : 'Brushless Hub Motor';
  const rangeText = specs ? specs.range : 'Long-range battery';

  const box = new THREE.Box3().setFromObject(scooterRoot);
  const size = box.getSize(new THREE.Vector3());
  const min = box.min;
  const max = box.max;

  const hotspotConfigs = [
    {
      id: 'cockpit',
      title: 'LED Cockpit & Controls',
      body: 'Integrated handlebar display with thumb throttle, regenerative brake lever and front LED headlight.',
      anchorObj: rig.stemFold || scooterRoot,
      worldPos: new THREE.Vector3(max.x * 0.65, max.y * 0.94, 0),
      cameraOffset: new THREE.Vector3(-0.7, 0.55, 1.35)
    },
    {
      id: 'hinge',
      title: 'Quick-Fold Locking Hinge',
      body: 'Reinforced folding collar lets you collapse the stem onto the deck in seconds for easy carrying.',
      anchorObj: rig.steering || scooterRoot,
      worldPos: new THREE.Vector3(max.x * 0.72, min.y + size.y * 0.34, 0.08),
      cameraOffset: new THREE.Vector3(0.9, 0.45, 1.45)
    },
    {
      id: 'deck',
      title: 'Deck & Battery Pack',
      body: `Anti-slip silicone deck housing a high-density battery cell pack rated for up to ${rangeText}.`,
      anchorObj: scooterRoot,
      worldPos: new THREE.Vector3(0, min.y + size.y * 0.2, 0.16),
      cameraOffset: new THREE.Vector3(0.3, 0.85, 2.0)
    },
    {
      id: 'motor',
      title: 'Rear Drive & Disc Brake',
      body: `${motorText} hub motor paired with ventilated disc braking and rear safety taillight.`,
      anchorObj: scooterRoot,
      worldPos: new THREE.Vector3(min.x * 0.78, min.y + size.y * 0.16, 0.12),
      cameraOffset: new THREE.Vector3(-1.1, 0.55, 1.55)
    }
  ];

  hotspotConfigs.forEach((cfg, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hotspot-pin';
    btn.textContent = String(idx + 1);
    btn.setAttribute('aria-label', cfg.title);
    btn.dataset.hotspotId = cfg.id;

    // Convert world position to anchorObj local position
    const localPoint = cfg.anchorObj.worldToLocal(cfg.worldPos.clone());

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectHotspot(cfg.id);
    });

    hotspotLayer.appendChild(btn);

    rig.hotspots.push({
      ...cfg,
      localPoint,
      el: btn
    });
  });

  hotspotLayer.hidden = !state.hotspotsVisible;
}

function selectHotspot(id) {
  const found = rig.hotspots.find((h) => h.id === id);
  if (!found) return;

  state.activeHotspotId = id;
  rig.hotspots.forEach((h) => {
    h.el.classList.toggle('active', h.id === id);
  });

  if (hotspotTitle) hotspotTitle.textContent = found.title;
  if (hotspotBody) hotspotBody.textContent = found.body;
  if (hotspotCard) hotspotCard.hidden = false;

  const worldPt = found.localPoint.clone();
  found.anchorObj.localToWorld(worldPt);
  animateCameraTo(worldPt.clone().add(found.cameraOffset), worldPt, 0.65);
}

function hideHotspotCard() {
  state.activeHotspotId = null;
  rig.hotspots.forEach((h) => h.el.classList.remove('active'));
  if (hotspotCard) hotspotCard.hidden = true;
}

function updateHotspotsProjection() {
  if (!state.hotspotsVisible || !camera || !modelContainer) return;

  const width = modelContainer.clientWidth;
  const height = modelContainer.clientHeight;
  if (!width || !height) return;

  const tempV = new THREE.Vector3();
  rig.hotspots.forEach((h) => {
    tempV.copy(h.localPoint);
    h.anchorObj.localToWorld(tempV);
    tempV.project(camera);

    const visible = tempV.z >= -1 && tempV.z <= 1;
    if (!visible) {
      h.el.style.display = 'none';
      return;
    }

    const x = (tempV.x * 0.5 + 0.5) * width;
    const y = (-tempV.y * 0.5 + 0.5) * height;
    h.el.style.display = 'grid';
    h.el.style.left = `${x}px`;
    h.el.style.top = `${y}px`;
  });
}

// INTERACTION API
function applyColourPreset(index) {
  state.colourIndex = ((index % COLOUR_PRESETS.length) + COLOUR_PRESETS.length) % COLOUR_PRESETS.length;
  const preset = COLOUR_PRESETS[state.colourIndex];

  rig.paintTargets.forEach((target) => {
    if (!preset.hex) {
      target.material.color.copy(target.originalColor);
    } else {
      const base = new THREE.Color(preset.hex);
      if (target.role === 'accent') {
        base.offsetHSL(0, 0.05, preset.id === 'arctic' ? -0.18 : 0.14);
      }
      target.material.color.copy(base);
    }
  });

  window.dispatchEvent(
    new CustomEvent('scoot3d:colour-updated', {
      detail: { id: preset.id, label: preset.label, index: state.colourIndex }
    })
  );
}

function setFolded(folded) {
  state.folded = Boolean(folded);
  if (state.folded && state.riding) {
    setRiding(false);
  }
  window.dispatchEvent(
    new CustomEvent('scoot3d:state-updated', { detail: { ...state } })
  );
}

function setRiding(riding) {
  state.riding = Boolean(riding);
  if (state.riding && state.folded) {
    state.folded = false;
  }
  if (rideHud) {
    rideHud.hidden = !state.riding;
  }
  window.dispatchEvent(
    new CustomEvent('scoot3d:state-updated', { detail: { ...state } })
  );
}

function setLights(on) {
  state.lightsOn = Boolean(on);

  rig.headlightMats.forEach((mat) => {
    if (!mat.emissive) return;
    mat.emissive.setHex(0xfff1c4);
    mat.emissiveIntensity = state.lightsOn ? 2.6 : 0.0;
  });

  rig.taillightMats.forEach((mat) => {
    if (!mat.emissive) return;
    mat.emissive.setHex(0xff1e1e);
    mat.emissiveIntensity = state.lightsOn ? 2.8 : 0.25;
  });

  if (rig.headlightSpot) {
    rig.headlightSpot.intensity = state.lightsOn ? 32 : 0;
  }
  if (rig.taillightGlow) {
    rig.taillightGlow.intensity = state.lightsOn ? 3.2 : 0;
  }

  window.dispatchEvent(
    new CustomEvent('scoot3d:state-updated', { detail: { ...state } })
  );
}

function setSteeringDeg(deg) {
  state.steerDeg = Math.max(-28, Math.min(28, Number(deg) || 0));
}

function setHotspotsVisible(visible) {
  state.hotspotsVisible = Boolean(visible);
  if (hotspotLayer) {
    hotspotLayer.hidden = !state.hotspotsVisible;
  }
  if (!state.hotspotsVisible) {
    hideHotspotCard();
  }
  window.dispatchEvent(
    new CustomEvent('scoot3d:state-updated', { detail: { ...state } })
  );
}

function resetAll() {
  state.folded = false;
  state.riding = false;
  state.steerDeg = 0;
  if (rideHud) rideHud.hidden = true;
  hideHotspotCard();
  applyColourPreset(0);
  setLights(state.environment === 'night');
  animateCameraTo(DEFAULT_CAMERA_POS, DEFAULT_CAMERA_TARGET, 0.65);

  window.dispatchEvent(
    new CustomEvent('scoot3d:state-updated', { detail: { ...state } })
  );
}

// LOAD BLENDER MODEL
function loadModel() {
  if (loaded || loading) return;
  loading = true;

  const modelPath = modelPaths[modelKey] || modelPaths['metro-one'];
  statusEl.hidden = false;
  statusEl.textContent = 'Loading 3D model...';

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#dbe0d8');

  camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.copy(DEFAULT_CAMERA_POS);

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  } catch (error) {
    console.error('WebGL is not available:', error);
    statusEl.textContent = 'Your browser does not support WebGL.';
    loading = false;
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(modelContainer.clientWidth, modelContainer.clientHeight);
  modelContainer.appendChild(renderer.domElement);

  // Environment reflections for realistic aluminum / graphite / rubber PBR
  pmremGenerator = new THREE.PMREMGenerator(renderer);
  envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.85;

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x888e86, 1.6);
  scene.add(hemiLight);
  sceneRefs.hemiLight = hemiLight;

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
  keyLight.position.set(4.5, 7.5, 5.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 22;
  keyLight.shadow.camera.left = -3.5;
  keyLight.shadow.camera.right = 3.5;
  keyLight.shadow.camera.top = 3.5;
  keyLight.shadow.camera.bottom = -3.5;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);
  sceneRefs.keyLight = keyLight;

  const rimLight = new THREE.DirectionalLight(0xdbe8ff, 0.8);
  rimLight.position.set(-5, 4, -4);
  scene.add(rimLight);
  sceneRefs.rimLight = rimLight;

  buildEnvironments();

  // Orbit Controls (Orbit, Zoom, AND Pan enabled)
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enableZoom = true;
  controls.enablePan = true;
  controls.minDistance = 1.4;
  controls.maxDistance = 11;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.target.copy(DEFAULT_CAMERA_TARGET);
  controls.addEventListener('start', function () {
    state.cameraAnim = null;
  });

  clock = new THREE.Clock();

  const loader = new GLTFLoader();

  function finalizeLoadedModel(rootObj) {
    scooterRoot = rootObj;

    // Setup rigging BEFORE scaling/centering so Blender local coordinates match
    if (modelKey === 'metro-plus') {
      setupRigMetroPlus(scooterRoot);
    } else {
      setupRigHierarchical(scooterRoot);
    }

    classifyMaterials(scooterRoot);

    // Measure and normalize scale & ground alignment (tires rest on y = 0)
    scooterRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scooterRoot);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    const maxDim = Math.max(size.x, size.y, size.z);
    const scale = maxDim > 0 ? 3.2 / maxDim : 1;

    scooterRoot.scale.setScalar(scale);
    scooterRoot.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(scooterRoot);
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3());

    // Center X/Z at 0, place bottom of tires cleanly at y = 0
    scooterRoot.position.x -= scaledCenter.x;
    scooterRoot.position.z -= scaledCenter.z;
    scooterRoot.position.y -= scaledBox.min.y;
    rig.baseRootY = scooterRoot.position.y;
    scooterRoot.updateMatrixWorld(true);

    // Estimate wheel radius for realistic road scrolling speed
    if (rig.rearWheel) {
      const wheelBox = new THREE.Box3().setFromObject(rig.rearWheel);
      rig.wheelRadiusWorld = Math.max(0.15, (wheelBox.max.y - wheelBox.min.y) * 0.5);
    }

    scene.add(scooterRoot);
    attachSceneLightsToScooter();
    setupHotspots();

    applyEnvironment(state.environment);
    setLights(state.lightsOn);

    controls.target.copy(DEFAULT_CAMERA_TARGET);
    controls.update();

    statusEl.hidden = true;
    loaded = true;
    loading = false;

    resizeViewer();
    animate();

    // Execute any queued initial action
    window.dispatchEvent(new CustomEvent('scoot3d:model-ready'));
  }

  function handleLoadError(error, failedPath) {
    console.error('Error loading Blender model:', error);
    statusEl.hidden = false;
    statusEl.textContent = `Could not load ${failedPath}. Check that the GLB file exists in the models folder.`;
    loading = false;
  }

  loader.load(
    modelPath,
    function (gltf) {
      if (countMeshes(gltf.scene) > 0) {
        finalizeLoadedModel(gltf.scene);
        return;
      }

      // Fallback when metro-max.glb is empty (extract Metro Max | ROOT from Trotinete.glb)
      loader.load(
        '../models/Trotinete.glb',
        function (fallbackGltf) {
          const maxNode = findNodeByPrefix(fallbackGltf.scene, 'Metro Max | ROOT');
          if (!maxNode) {
            handleLoadError(new Error('Metro Max | ROOT not found'), '../models/Trotinete.glb');
            return;
          }
          maxNode.position.set(0, 0, 0);
          const wrapper = new THREE.Group();
          wrapper.add(maxNode);
          finalizeLoadedModel(wrapper);
        },
        undefined,
        (err) => handleLoadError(err, '../models/Trotinete.glb')
      );
    },
    function (progress) {
      if (progress.total > 0) {
        const percentage = Math.round((progress.loaded / progress.total) * 100);
        statusEl.textContent = `Loading 3D model... ${percentage}%`;
      }
    },
    (err) => handleLoadError(err, modelPath)
  );
}

// ANIMATION LOOP
function animate() {
  animationId = requestAnimationFrame(animate);

  const dt = Math.min(clock ? clock.getDelta() : 0.016, 0.05);
  const elapsed = clock ? clock.elapsedTime : 0;

  // 1. Camera transition easing
  if (state.cameraAnim && camera && controls) {
    state.cameraAnim.t += dt / state.cameraAnim.duration;
    const rawT = Math.min(state.cameraAnim.t, 1);
    const k = easeInOutCubic(rawT);
    camera.position.lerpVectors(state.cameraAnim.startPos, state.cameraAnim.endPos, k);
    controls.target.lerpVectors(state.cameraAnim.startTarget, state.cameraAnim.endTarget, k);
    if (rawT >= 1) {
      state.cameraAnim = null;
    }
  }

  // 2. Fold / Unfold smooth interpolation
  const targetFold = state.folded ? 1 : 0;
  state.foldProgress += (targetFold - state.foldProgress) * Math.min(1, dt * 6.5);
  if (rig.stemFold) {
    const angle = easeInOutCubic(state.foldProgress) * rig.stemFoldMaxAngle;
    rig.stemFold.rotation[rig.stemFoldAxis] = rig.stemFoldBaseAngle + angle;
  }

  // 3. Riding simulation (wheel rotation + gentle steer sway + subtle suspension + scrolling road)
  const targetRide = state.riding ? 1 : 0;
  state.rideIntensity += (targetRide - state.rideIntensity) * Math.min(1, dt * 4.0);

  if (state.rideIntensity > 0.005) {
    const wheelOmega = 10.5 * state.rideIntensity;
    if (rig.rearWheel) rig.rearWheel.rotation.z -= wheelOmega * dt;
    if (rig.frontWheel) rig.frontWheel.rotation.z -= wheelOmega * dt;

    // Subtle riding suspension micro-bounce & slight forward riding lean
    if (scooterRoot) {
      scooterRoot.position.y = rig.baseRootY + Math.sin(elapsed * 12) * 0.004 * state.rideIntensity;
      scooterRoot.rotation.z = -0.014 * state.rideIntensity;
    }

    // Scroll road dashes backward (-X) in Urban / Night
    if (state.environment === 'urban' || state.environment === 'night') {
      const linearSpeed = wheelOmega * rig.wheelRadiusWorld;
      sceneRefs.roadDashes.forEach((dash) => {
        dash.position.x -= linearSpeed * dt;
        if (dash.position.x < -21.25) {
          dash.position.x += 42.5;
        }
      });
    }
  } else if (scooterRoot) {
    scooterRoot.position.y = rig.baseRootY;
    scooterRoot.rotation.z = 0;
  }

  // 4. Steering angle (manual slider + subtle weave when riding)
  const manualSteerRad = THREE.MathUtils.degToRad(state.steerDeg);
  const rideSwayRad = state.rideIntensity > 0.01 ? Math.sin(elapsed * 1.9) * 0.14 * state.rideIntensity : 0;
  const targetSteerRad = manualSteerRad + rideSwayRad;
  state.currentSteerRad += (targetSteerRad - state.currentSteerRad) * Math.min(1, dt * 8);

  if (rig.steering) {
    const q = new THREE.Quaternion().setFromAxisAngle(rig.steeringAxis, state.currentSteerRad);
    rig.steering.quaternion.copy(rig.steeringBaseQuat).multiply(q);
  }

  if (controls) controls.update();
  if (renderer && scene && camera) renderer.render(scene, camera);

  updateHotspotsProjection();
}

// PUBLIC EVENT LISTENERS
window.addEventListener('scoot3d:show-model', function () {
  if (!loaded && !loading) {
    loadModel();
  }
  resizeViewer();
});

window.addEventListener('resize', function () {
  if (modelContainer && !modelContainer.hidden) {
    resizeViewer();
  }
});

if (hotspotClose) {
  hotspotClose.addEventListener('click', hideHotspotCard);
}

// Expose clean API for UI buttons in detalhe.html
window.scoot3dViewer = {
  COLOUR_PRESETS,
  ensureLoaded: () => {
    if (!loaded && !loading) loadModel();
  },
  isLoaded: () => loaded,
  cycleColour: () => applyColourPreset(state.colourIndex + 1),
  setColourById: (id) => {
    const idx = COLOUR_PRESETS.findIndex((c) => c.id === id);
    if (idx !== -1) applyColourPreset(idx);
  },
  toggleFold: () => setFolded(!state.folded),
  toggleRiding: () => setRiding(!state.riding),
  toggleLights: () => setLights(!state.lightsOn),
  toggleHotspots: () => setHotspotsVisible(!state.hotspotsVisible),
  setSteerDeg: setSteeringDeg,
  setEnvironment: applyEnvironment,
  setCameraPreset: (presetName) => {
    const preset = CAMERA_PRESETS[presetName];
    if (preset) animateCameraTo(preset.pos, preset.target, 0.65);
  },
  resetView: resetAll,
  getState: () => ({ ...state })
};
