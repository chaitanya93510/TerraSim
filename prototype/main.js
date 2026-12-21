import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  AUDIENCES,
  MIN_YEAR,
  SEASONS,
  createGridBlocksData,
  getBlockRisk,
  getInspectorMetrics,
  sampleRiskColor,
} from './riskData.js';

const COLORS = {
  background: 0x0b0f17,
  ground: 0x0e1420,
  gridMajor: 0x263248,
  gridMinor: 0x161f30,
  edgeBase: new THREE.Color(0x475569),
  edgeHighlight: new THREE.Color(0xf8fafc),
  ambient: 0x94a3b8,
  keyLight: 0xe2e8f0,
  rimLight: 0x38bdf8,
};

const DEFAULT_CAMERA_POS = new THREE.Vector3(24, 20, 24);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  return renderer;
}

function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.background);
  scene.fog = new THREE.FogExp2(COLORS.background, 0.014);
  return scene;
}

function createCamera() {
  const camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.1,
    250
  );
  camera.position.copy(DEFAULT_CAMERA_POS);
  return camera;
}

function createControls(camera, domElement) {
  const controls = new OrbitControls(camera, domElement);
  controls.target.copy(DEFAULT_TARGET);

  // Smooth damping for mouse, trackpad, and touch gestures
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;

  // Safe vertical tilt limits so the camera never flips under the map
  controls.maxPolarAngle = Math.PI / 2.2;
  controls.minPolarAngle = 0.2;

  // Sensible zoom range
  controls.minDistance = 10;
  controls.maxDistance = 65;

  // Ground-plane panning and balanced input speeds
  controls.screenSpacePanning = false;
  controls.rotateSpeed = 0.7;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.85;

  // Mobile-ready touch gestures: 1-finger rotate, 2-finger pinch-zoom & pan
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN,
  };

  controls.update();
  return controls;
}

function addLighting(scene) {
  const hemiLight = new THREE.HemisphereLight(
    COLORS.ambient,
    COLORS.background,
    0.8
  );
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(COLORS.keyLight, 1.3);
  keyLight.position.set(18, 32, 16);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 5;
  keyLight.shadow.camera.far = 90;
  const shadowExtent = 22;
  keyLight.shadow.camera.left = -shadowExtent;
  keyLight.shadow.camera.right = shadowExtent;
  keyLight.shadow.camera.top = shadowExtent;
  keyLight.shadow.camera.bottom = -shadowExtent;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(COLORS.rimLight, 0.45);
  rimLight.position.set(-20, 14, -18);
  scene.add(rimLight);
}

function addGroundAndGrid(scene) {
  const groundGeometry = new THREE.PlaneGeometry(140, 140);
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.ground,
    roughness: 0.95,
    metalness: 0.05,
  });
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  scene.add(ground);

  const gridHelper = new THREE.GridHelper(
    60,
    30,
    COLORS.gridMajor,
    COLORS.gridMinor
  );
  gridHelper.position.y = 0;
  if (Array.isArray(gridHelper.material)) {
    gridHelper.material.forEach((mat) => {
      mat.transparent = true;
      mat.opacity = 0.65;
    });
  } else {
    gridHelper.material.transparent = true;
    gridHelper.material.opacity = 0.65;
  }
  scene.add(gridHelper);
}

function buildCityBlocks(scene, blocksData) {
  const gridSize = 6;
  const blockSize = 2.6;
  const spacing = 4.0;
  const halfExtent = ((gridSize - 1) * spacing) / 2;

  const cityGroup = new THREE.Group();
  const blockEntries = [];
  const blockMeshes = [];

  blocksData.forEach((data) => {
    const geometry = new THREE.BoxGeometry(blockSize, data.height, blockSize);
    const material = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.8,
      metalness: 0.12,
    });

    const mesh = new THREE.Mesh(geometry, material);
    const x = data.col * spacing - halfExtent;
    const z = data.row * spacing - halfExtent;
    mesh.position.set(x, data.height / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const edgesGeometry = new THREE.EdgesGeometry(geometry);
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: COLORS.edgeBase.clone(),
      transparent: true,
      opacity: 0.6,
    });
    const edges = new THREE.LineSegments(edgesGeometry, edgeMaterial);
    mesh.add(edges);

    const entry = {
      data,
      mesh,
      material,
      edgeMaterial,
      targetColor: new THREE.Color(0x1e293b),
      targetEmissive: new THREE.Color(0x000000),
      targetEmissiveIntensity: 0,
      targetEdgeColor: COLORS.edgeBase.clone(),
      targetEdgeOpacity: 0.6,
    };

    mesh.userData.blockEntry = entry;
    cityGroup.add(mesh);
    blockEntries.push(entry);
    blockMeshes.push(mesh);
  });

  scene.add(cityGroup);
  return { blockEntries, blockMeshes };
}

function init() {
  const canvas = document.getElementById('scene-canvas');
  const resetButton = document.getElementById('reset-view-btn');
  const yearSlider = document.getElementById('year-slider');
  const yearReadout = document.getElementById('year-readout');
  const audienceButtons = document.querySelectorAll('[data-audience]');
  const seasonButtons = document.querySelectorAll('[data-season]');
  const legendSeasonLabel = document.getElementById('legend-season-label');
  const legendRamp = document.getElementById('legend-ramp');

  const inspectorCard = document.getElementById('inspector-card');
  const inspectorId = document.getElementById('inspector-id');
  const inspectorPinBadge = document.getElementById('inspector-pin-badge');
  const inspectorSector = document.getElementById('inspector-sector');
  const inspectorCloseBtn = document.getElementById('inspector-close-btn');
  const inspectorTier = document.getElementById('inspector-tier');
  const inspectorResident = document.getElementById('inspector-resident');
  const inspectorPlanner = document.getElementById('inspector-planner');
  const inspectorSummary = document.getElementById('inspector-summary');
  const metricPrimaryLabel = document.getElementById('metric-primary-label');
  const metricPrimaryValue = document.getElementById('metric-primary-value');
  const metricRiskIndex = document.getElementById('metric-risk-index');
  const metricAnnualDamage = document.getElementById('metric-annual-damage');

  const state = {
    year: MIN_YEAR,
    season: SEASONS.HEAT,
    audience: AUDIENCES.RESIDENT,
    hoveredEntry: null,
    pinnedEntry: null,
    isResetting: false,
  };

  const renderer = createRenderer(canvas);
  const scene = createScene();
  const camera = createCamera();
  const controls = createControls(camera, renderer.domElement);

  addLighting(scene);
  addGroundAndGrid(scene);

  const blocksData = createGridBlocksData();
  const { blockEntries, blockMeshes } = buildCityBlocks(scene, blocksData);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const downPos = { x: 0, y: 0 };

  function updateBlockTargets() {
    const activeEntry = state.pinnedEntry || state.hoveredEntry;

    blockEntries.forEach((entry) => {
      const risk = getBlockRisk(entry.data, state.season, state.year);
      sampleRiskColor(risk, state.season, entry.targetColor);

      const isActive = entry === activeEntry;

      // Subtle emissive glow for high-risk hotspots and active selection
      if (risk >= 0.58) {
        entry.targetEmissive.copy(entry.targetColor);
        entry.targetEmissiveIntensity = 0.12 + (risk - 0.58) * 0.65;
      } else {
        entry.targetEmissive.setHex(0x000000);
        entry.targetEmissiveIntensity = 0;
      }

      if (isActive) {
        entry.targetEmissive.copy(entry.targetColor);
        entry.targetEmissiveIntensity = Math.max(
          entry.targetEmissiveIntensity + 0.18,
          0.24
        );
        entry.targetEdgeColor.copy(COLORS.edgeHighlight);
        entry.targetEdgeOpacity = 0.95;
      } else {
        entry.targetEdgeColor.copy(COLORS.edgeBase).lerp(entry.targetColor, 0.45);
        entry.targetEdgeOpacity = 0.55 + risk * 0.25;
      }
    });
  }

  function renderInspector() {
    const activeEntry = state.pinnedEntry || state.hoveredEntry;
    if (!activeEntry) {
      inspectorCard.classList.add('is-hidden');
      return;
    }

    inspectorCard.classList.remove('is-hidden');
    inspectorId.textContent = activeEntry.data.id;
    inspectorSector.textContent = activeEntry.data.sector;

    const isPinned = Boolean(state.pinnedEntry);
    inspectorPinBadge.classList.toggle('is-hidden', !isPinned);
    inspectorCloseBtn.classList.toggle('is-hidden', !isPinned);

    const metrics = getInspectorMetrics(
      activeEntry.data,
      state.season,
      state.year
    );

    inspectorTier.textContent = metrics.tier.label;
    inspectorTier.className = `tier-pill tier-${metrics.tier.key}`;

    const isResident = state.audience === AUDIENCES.RESIDENT;
    inspectorResident.classList.toggle('is-hidden', !isResident);
    inspectorPlanner.classList.toggle('is-hidden', isResident);

    inspectorSummary.textContent = metrics.residentSummary;
    metricPrimaryLabel.textContent = metrics.primaryLabel;
    metricPrimaryValue.textContent = metrics.primaryValue;
    metricRiskIndex.textContent = metrics.riskIndex;
    metricAnnualDamage.textContent = metrics.annualDamage;
  }

  function updateSeasonUI() {
    const isHeat = state.season === SEASONS.HEAT;
    legendSeasonLabel.textContent = isHeat
      ? 'Summer Heatwave'
      : 'Monsoon Flood';
    legendRamp.classList.toggle('is-heat', isHeat);
    legendRamp.classList.toggle('is-flood', !isHeat);

    seasonButtons.forEach((btn) => {
      const active = btn.dataset.season === state.season;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function updateAudienceUI() {
    audienceButtons.forEach((btn) => {
      const active = btn.dataset.audience === state.audience;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    renderInspector();
  }

  function pickBlockAtClientPos(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(blockMeshes, false);
    return hits.length > 0 ? hits[0].object.userData.blockEntry : null;
  }

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const hitEntry = pickBlockAtClientPos(event.clientX, event.clientY);
    canvas.style.cursor = hitEntry ? 'pointer' : 'grab';

    if (hitEntry !== state.hoveredEntry) {
      state.hoveredEntry = hitEntry;
      updateBlockTargets();
      if (!state.pinnedEntry) {
        renderInspector();
      }
    }
  });

  canvas.addEventListener('pointerleave', () => {
    if (state.hoveredEntry) {
      state.hoveredEntry = null;
      updateBlockTargets();
      if (!state.pinnedEntry) {
        renderInspector();
      }
    }
  });

  canvas.addEventListener('pointerdown', (event) => {
    downPos.x = event.clientX;
    downPos.y = event.clientY;
  });

  canvas.addEventListener('pointerup', (event) => {
    const dx = event.clientX - downPos.x;
    const dy = event.clientY - downPos.y;
    if (Math.hypot(dx, dy) > 6) return; // Ignore orbit/pan drags

    const hitEntry = pickBlockAtClientPos(event.clientX, event.clientY);
    if (hitEntry) {
      state.pinnedEntry = state.pinnedEntry === hitEntry ? null : hitEntry;
    } else {
      state.pinnedEntry = null;
    }

    updateBlockTargets();
    renderInspector();
  });

  inspectorCloseBtn.addEventListener('click', () => {
    state.pinnedEntry = null;
    updateBlockTargets();
    renderInspector();
  });

  yearSlider.addEventListener('input', (event) => {
    state.year = Number(event.target.value);
    yearReadout.textContent = String(state.year);
    updateBlockTargets();
    renderInspector();
  });

  seasonButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextSeason = btn.dataset.season;
      if (nextSeason === state.season) return;
      state.season = nextSeason;
      updateSeasonUI();
      updateBlockTargets();
      renderInspector();
    });
  });

  audienceButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextAudience = btn.dataset.audience;
      if (nextAudience === state.audience) return;
      state.audience = nextAudience;
      updateAudienceUI();
    });
  });

  resetButton.addEventListener('click', () => {
    state.isResetting = true;
  });

  controls.addEventListener('start', () => {
    state.isResetting = false;
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  });

  // Initialize visual state
  updateSeasonUI();
  updateBlockTargets();

  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.1);
    const colorAlpha = 1 - Math.exp(-8 * dt);

    blockEntries.forEach((entry) => {
      entry.material.color.lerp(entry.targetColor, colorAlpha);
      entry.material.emissive.lerp(entry.targetEmissive, colorAlpha);
      entry.material.emissiveIntensity +=
        (entry.targetEmissiveIntensity - entry.material.emissiveIntensity) *
        colorAlpha;
      entry.edgeMaterial.color.lerp(entry.targetEdgeColor, colorAlpha);
      entry.edgeMaterial.opacity +=
        (entry.targetEdgeOpacity - entry.edgeMaterial.opacity) * colorAlpha;
    });

    if (state.isResetting) {
      const camAlpha = 1 - Math.exp(-6 * dt);
      camera.position.lerp(DEFAULT_CAMERA_POS, camAlpha);
      controls.target.lerp(DEFAULT_TARGET, camAlpha);

      const posDone = camera.position.distanceTo(DEFAULT_CAMERA_POS) < 0.03;
      const targetDone = controls.target.distanceTo(DEFAULT_TARGET) < 0.03;

      if (posDone && targetDone) {
        camera.position.copy(DEFAULT_CAMERA_POS);
        controls.target.copy(DEFAULT_TARGET);
        state.isResetting = false;
      }
    }

    controls.update();
    renderer.render(scene, camera);
  }

  animate();
}

init();
