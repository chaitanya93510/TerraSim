import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const COLORS = {
  background: 0x0b0f17,
  ground: 0x0e1420,
  gridMajor: 0x263248,
  gridMinor: 0x161f30,
  building: 0x1e293b,
  edge: 0x475569,
  ambient: 0x94a3b8,
  keyLight: 0xe2e8f0,
  rimLight: 0x38bdf8,
};

const DEFAULT_CAMERA_POS = new THREE.Vector3(24, 20, 24);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

const BLOCK_HEIGHTS = [
  [1.8, 3.2, 5.4, 4.1, 2.4, 1.5],
  [2.6, 6.2, 8.5, 5.8, 3.9, 2.1],
  [3.4, 7.4, 11.2, 9.6, 5.2, 2.8],
  [2.9, 5.8, 8.8, 7.1, 4.4, 2.3],
  [2.1, 4.2, 5.6, 4.9, 3.1, 1.9],
  [1.4, 2.5, 3.7, 3.0, 2.0, 1.3],
];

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
  renderer.toneMappingExposure = 1.05;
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

  // Smooth damping for mouse and trackpad gestures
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

  controls.update();
  return controls;
}

function addLighting(scene) {
  const hemiLight = new THREE.HemisphereLight(
    COLORS.ambient,
    COLORS.background,
    0.75
  );
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(COLORS.keyLight, 1.35);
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

  // Subtle cool rim light from the opposite quadrant for architectural edge definition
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

function addCityBlocks(scene) {
  const gridSize = 6;
  const blockSize = 2.6;
  const spacing = 4.0;
  const halfExtent = ((gridSize - 1) * spacing) / 2;

  const blockMaterial = new THREE.MeshStandardMaterial({
    color: COLORS.building,
    roughness: 0.85,
    metalness: 0.12,
  });

  const edgeMaterial = new THREE.LineBasicMaterial({
    color: COLORS.edge,
    transparent: true,
    opacity: 0.55,
  });

  const cityGroup = new THREE.Group();

  for (let row = 0; row < gridSize; row += 1) {
    for (let col = 0; col < gridSize; col += 1) {
      const height = BLOCK_HEIGHTS[row][col];
      const geometry = new THREE.BoxGeometry(blockSize, height, blockSize);
      const mesh = new THREE.Mesh(geometry, blockMaterial);

      const x = col * spacing - halfExtent;
      const z = row * spacing - halfExtent;
      mesh.position.set(x, height / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const edgesGeometry = new THREE.EdgesGeometry(geometry);
      const edges = new THREE.LineSegments(edgesGeometry, edgeMaterial);
      mesh.add(edges);

      cityGroup.add(mesh);
    }
  }

  scene.add(cityGroup);
}

function init() {
  const canvas = document.getElementById('scene-canvas');
  const resetButton = document.getElementById('reset-view-btn');

  const renderer = createRenderer(canvas);
  const scene = createScene();
  const camera = createCamera();
  const controls = createControls(camera, renderer.domElement);

  addLighting(scene);
  addGroundAndGrid(scene);
  addCityBlocks(scene);

  let isResetting = false;

  resetButton.addEventListener('click', () => {
    isResetting = true;
  });

  // Cancel smooth reset immediately if the user grabs the viewport
  controls.addEventListener('start', () => {
    isResetting = false;
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  });

  function animate() {
    requestAnimationFrame(animate);

    if (isResetting) {
      const lerpAlpha = 0.08;
      camera.position.lerp(DEFAULT_CAMERA_POS, lerpAlpha);
      controls.target.lerp(DEFAULT_TARGET, lerpAlpha);

      const posDone = camera.position.distanceTo(DEFAULT_CAMERA_POS) < 0.03;
      const targetDone = controls.target.distanceTo(DEFAULT_TARGET) < 0.03;

      if (posDone && targetDone) {
        camera.position.copy(DEFAULT_CAMERA_POS);
        controls.target.copy(DEFAULT_TARGET);
        isResetting = false;
      }
    }

    controls.update();
    renderer.render(scene, camera);
  }

  animate();
}

init();
