import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  AUDIENCES,
  INITIAL_BUDGET_CR,
  INTERVENTIONS,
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

  controls.enableDamping = true;
  controls.dampingFactor = 0.06;

  controls.maxPolarAngle = Math.PI / 2.2;
  controls.minPolarAngle = 0.2;

  controls.minDistance = 10;
  controls.maxDistance = 65;

  controls.screenSpacePanning = false;
  controls.rotateSpeed = 0.7;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.85;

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

    // Subtle rooftop indicator cap for placed resilience interventions
    const capGeometry = new THREE.BoxGeometry(blockSize * 0.86, 0.14, blockSize * 0.86);
    const capMaterial = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.15,
      transparent: true,
      opacity: 0.92,
    });
    const capMesh = new THREE.Mesh(capGeometry, capMaterial);
    capMesh.position.y = data.height / 2 + 0.08;
    capMesh.visible = false;
    capMesh.scale.set(0.01, 1, 0.01);
    mesh.add(capMesh);

    const entry = {
      data,
      mesh,
      material,
      edgeMaterial,
      capMesh,
      capMaterial,
      interventionId: null,
      targetCapScale: 0.01,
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
  const toolButtons = document.querySelectorAll('[data-tool]');
  const legendSeasonLabel = document.getElementById('legend-season-label');
  const legendRamp = document.getElementById('legend-ramp');

  const toolbarBudgetPill = document.getElementById('toolbar-budget-pill');
  const budgetCard = document.getElementById('budget-card');
  const budgetRemainingEl = document.getElementById('budget-remaining');
  const budgetSpentEl = document.getElementById('budget-spent');
  const toastEl = document.getElementById('hud-toast');

  const inspectorCard = document.getElementById('inspector-card');
  const inspectorId = document.getElementById('inspector-id');
  const inspectorPinBadge = document.getElementById('inspector-pin-badge');
  const inspectorSector = document.getElementById('inspector-sector');
  const inspectorCloseBtn = document.getElementById('inspector-close-btn');
  const inspectorTier = document.getElementById('inspector-tier');
  const inspectorUpgradeRow = document.getElementById('inspector-upgrade-row');
  const inspectorUpgradePill = document.getElementById('inspector-upgrade-pill');
  const inspectorResident = document.getElementById('inspector-resident');
  const inspectorPlanner = document.getElementById('inspector-planner');
  const inspectorSummary = document.getElementById('inspector-summary');
  const inspectorImpactNote = document.getElementById('inspector-impact-note');
  const metricPrimaryLabel = document.getElementById('metric-primary-label');
  const metricPrimaryValue = document.getElementById('metric-primary-value');
  const metricRiskIndex = document.getElementById('metric-risk-index');
  const metricReduction = document.getElementById('metric-reduction');
  const metricAnnualDamage = document.getElementById('metric-annual-damage');
  const metricRoi = document.getElementById('metric-roi');

  const state = {
    year: MIN_YEAR,
    season: SEASONS.HEAT,
    audience: AUDIENCES.RESIDENT,
    activeTool: null,
    remainingBudgetCr: INITIAL_BUDGET_CR,
    totalSpentCr: 0,
    hoveredEntry: null,
    pinnedEntry: null,
    isResetting: false,
  };

  let toastTimer = null;
  function showToast(message, isInfo = false) {
    toastEl.textContent = message;
    toastEl.classList.toggle('is-info', isInfo);
    toastEl.classList.remove('is-hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('is-hidden');
    }, 2600);
  }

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

  function updateBudgetUI() {
    const remaining = Math.max(0, state.remainingBudgetCr);
    const spent = Math.max(0, state.totalSpentCr);
    toolbarBudgetPill.textContent = `₹${remaining.toFixed(1)} Cr`;
    toolbarBudgetPill.classList.toggle('is-low', remaining < 2.0);
    budgetRemainingEl.textContent = `₹ ${remaining.toFixed(1)} Cr`;
    budgetSpentEl.textContent = `₹ ${spent.toFixed(1)} Cr`;
  }

  function updateBlockTargets() {
    const activeEntry = state.pinnedEntry || state.hoveredEntry;

    blockEntries.forEach((entry) => {
      const risk = getBlockRisk(
        entry.data,
        state.season,
        state.year,
        entry.interventionId
      );
      sampleRiskColor(risk, state.season, entry.targetColor);

      const isActive = entry === activeEntry;
      const intervention = entry.interventionId
        ? INTERVENTIONS[entry.interventionId]
        : null;

      if (intervention) {
        entry.capMesh.visible = true;
        entry.targetCapScale = 1;
        entry.capMaterial.color.set(intervention.color);
        entry.capMaterial.emissive.set(intervention.color);
      } else {
        entry.targetCapScale = 0.01;
      }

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
      } else if (intervention) {
        entry.targetEdgeColor.set(intervention.color);
        entry.targetEdgeOpacity = 0.85;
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

    const intervention = activeEntry.interventionId
      ? INTERVENTIONS[activeEntry.interventionId]
      : null;

    inspectorUpgradeRow.classList.toggle('is-hidden', !intervention);
    if (intervention) {
      inspectorUpgradePill.textContent = `${intervention.name} (₹${intervention.costCr.toFixed(1)} Cr)`;
    }

    const metrics = getInspectorMetrics(
      activeEntry.data,
      state.season,
      state.year,
      activeEntry.interventionId
    );

    inspectorTier.textContent = metrics.tier.label;
    inspectorTier.className = `tier-pill tier-${metrics.tier.key}`;

    const isResident = state.audience === AUDIENCES.RESIDENT;
    inspectorResident.classList.toggle('is-hidden', !isResident);
    inspectorPlanner.classList.toggle('is-hidden', isResident);

    inspectorSummary.textContent = metrics.residentSummary;
    inspectorImpactNote.classList.toggle('is-hidden', !metrics.residentImpactNote);
    inspectorImpactNote.textContent = metrics.residentImpactNote;

    metricPrimaryLabel.textContent = metrics.primaryLabel;
    metricPrimaryValue.textContent = metrics.primaryValue;
    metricRiskIndex.textContent = metrics.riskIndex;
    metricReduction.textContent =
      metrics.reductionPct > 0 ? `-${metrics.reductionPct}%` : '0%';
    metricAnnualDamage.textContent = metrics.annualDamage;
    metricRoi.textContent = metrics.roi10Yr;
  }

  function applyInterventionToBlock(entry, toolId) {
    if (toolId === 'remove') {
      if (!entry.interventionId) {
        showToast('No upgrade on this block to remove.', true);
        return;
      }
      const prev = INTERVENTIONS[entry.interventionId];
      state.remainingBudgetCr = Number(
        (state.remainingBudgetCr + prev.costCr).toFixed(2)
      );
      state.totalSpentCr = Number(
        Math.max(0, state.totalSpentCr - prev.costCr).toFixed(2)
      );
      entry.interventionId = null;
      updateBudgetUI();
      updateBlockTargets();
      renderInspector();
      showToast(`Removed ${prev.name} (+₹${prev.costCr.toFixed(1)} Cr refunded)`, true);
      return;
    }

    const next = INTERVENTIONS[toolId];
    if (!next) return;

    if (entry.interventionId === toolId) {
      showToast(`${next.name} is already installed on ${entry.data.id}.`, true);
      return;
    }

    const refund = entry.interventionId
      ? INTERVENTIONS[entry.interventionId].costCr
      : 0;
    const netCost = Number((next.costCr - refund).toFixed(2));

    if (netCost > state.remainingBudgetCr + 1e-6) {
      showToast(
        `Insufficient budget: need ₹${next.costCr.toFixed(1)} Cr (₹${state.remainingBudgetCr.toFixed(1)} Cr left)`
      );
      return;
    }

    state.remainingBudgetCr = Number((state.remainingBudgetCr - netCost).toFixed(2));
    state.totalSpentCr = Number((state.totalSpentCr + netCost).toFixed(2));
    entry.interventionId = toolId;

    updateBudgetUI();
    updateBlockTargets();
    renderInspector();
  }

  function updateToolUI() {
    toolButtons.forEach((btn) => {
      const active = btn.dataset.tool === state.activeTool;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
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
    const isPlanner = state.audience === AUDIENCES.PLANNER;
    budgetCard.classList.toggle('is-hidden', !isPlanner);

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
    canvas.style.cursor = hitEntry
      ? state.activeTool
        ? 'crosshair'
        : 'pointer'
      : 'grab';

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
    if (event.button !== 0) return;
    const dx = event.clientX - downPos.x;
    const dy = event.clientY - downPos.y;
    if (Math.hypot(dx, dy) > 6) return;

    const hitEntry = pickBlockAtClientPos(event.clientX, event.clientY);
    if (hitEntry) {
      if (state.activeTool) {
        state.pinnedEntry = hitEntry;
        applyInterventionToBlock(hitEntry, state.activeTool);
      } else {
        state.pinnedEntry = state.pinnedEntry === hitEntry ? null : hitEntry;
        updateBlockTargets();
        renderInspector();
      }
    } else {
      state.pinnedEntry = null;
      updateBlockTargets();
      renderInspector();
    }
  });

  // Right-click shortcut to remove/refund an upgraded block
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const dx = event.clientX - downPos.x;
    const dy = event.clientY - downPos.y;
    if (Math.hypot(dx, dy) > 6) return;

    const hitEntry = pickBlockAtClientPos(event.clientX, event.clientY);
    if (hitEntry && hitEntry.interventionId) {
      state.pinnedEntry = hitEntry;
      applyInterventionToBlock(hitEntry, 'remove');
    }
  });

  toolButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const toolId = btn.dataset.tool;
      state.activeTool = state.activeTool === toolId ? null : toolId;
      updateToolUI();
    });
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

  updateBudgetUI();
  updateSeasonUI();
  updateAudienceUI();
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

      if (entry.capMesh.visible) {
        const nextScale =
          entry.capMesh.scale.x +
          (entry.targetCapScale - entry.capMesh.scale.x) * colorAlpha;
        entry.capMesh.scale.set(nextScale, 1, nextScale);
        if (entry.targetCapScale < 0.05 && nextScale < 0.03) {
          entry.capMesh.visible = false;
        }
      }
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
