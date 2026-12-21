import * as THREE from 'three';

export const MIN_YEAR = 2026;
export const MAX_YEAR = 2050;
export const YEAR_STEP = 2;

export const SEASONS = {
  HEAT: 'heat',
  FLOOD: 'flood',
};

export const AUDIENCES = {
  RESIDENT: 'resident',
  PLANNER: 'planner',
};

// 6x6 Navi Mumbai Pilot Grid building heights (meters scaled to scene units)
export const BLOCK_HEIGHTS = [
  [1.8, 3.2, 5.4, 4.1, 2.4, 1.5],
  [2.6, 6.2, 8.5, 5.8, 3.9, 2.1],
  [3.4, 7.4, 11.2, 9.6, 5.2, 2.8],
  [2.9, 5.8, 8.8, 7.1, 4.4, 2.3],
  [2.1, 4.2, 5.6, 4.9, 3.1, 1.9],
  [1.4, 2.5, 3.7, 3.0, 2.0, 1.3],
];

// Baseline 2026 Heat Risk (0.0 - 1.0)
// 3 distinct inland dense-urban hotspots: [1][3] (0.78), [2][2] (0.85), [3][1] (0.74)
const BASE_HEAT_RISK = [
  [0.18, 0.24, 0.34, 0.29, 0.21, 0.14],
  [0.25, 0.44, 0.52, 0.78, 0.36, 0.20],
  [0.31, 0.49, 0.85, 0.56, 0.41, 0.24],
  [0.28, 0.74, 0.54, 0.46, 0.33, 0.22],
  [0.22, 0.35, 0.40, 0.32, 0.25, 0.17],
  [0.15, 0.21, 0.27, 0.23, 0.18, 0.12],
];

// Baseline 2026 Monsoon Flood Risk (0.0 - 1.0)
// 3 distinct low-lying creek/drainage hotspots: [3][5] (0.75), [4][4] (0.86), [5][3] (0.80)
const BASE_FLOOD_RISK = [
  [0.14, 0.18, 0.22, 0.26, 0.31, 0.38],
  [0.16, 0.20, 0.24, 0.30, 0.39, 0.47],
  [0.19, 0.22, 0.27, 0.35, 0.48, 0.55],
  [0.21, 0.25, 0.32, 0.43, 0.54, 0.75],
  [0.24, 0.31, 0.41, 0.56, 0.86, 0.62],
  [0.28, 0.36, 0.49, 0.80, 0.64, 0.51],
];

const SECTOR_NAMES = [
  'Vashi Node',
  'Sanpada East',
  'Turbhe Industrial',
  'Nerul North',
  'Seawoods Creek',
  'Belapur Basin',
];

export function createGridBlocksData() {
  const blocks = [];
  for (let row = 0; row < 6; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      const id = `NM-${row + 1}${String.fromCharCode(65 + col)}`;
      const baseHeat = BASE_HEAT_RISK[row][col];
      const baseFlood = BASE_FLOOD_RISK[row][col];
      const households = Math.round(65 + BLOCK_HEIGHTS[row][col] * 24 + ((row + col) % 3) * 18);

      blocks.push({
        index: row * 6 + col,
        row,
        col,
        id,
        sector: SECTOR_NAMES[row],
        height: BLOCK_HEIGHTS[row][col],
        baseHeat,
        baseFlood,
        households,
      });
    }
  }
  return blocks;
}

/**
 * Non-linear temporal intensification from 2026 to 2050.
 * Accelerates in later decades while preserving clear contrast between hotspots and low-risk blocks.
 */
export function getProjectedRisk(baseScore, year) {
  const t = THREE.MathUtils.clamp((year - MIN_YEAR) / (MAX_YEAR - MIN_YEAR), 0, 1);
  const nonLinearGrowth = 0.44 * Math.pow(t, 1.38) * (0.45 + 0.55 * baseScore);
  return THREE.MathUtils.clamp(baseScore + nonLinearGrowth, 0, 1);
}

export function getBlockRisk(block, season, year) {
  const base = season === SEASONS.HEAT ? block.baseHeat : block.baseFlood;
  return getProjectedRisk(base, year);
}

// Perceptually uniform, colorblind-safe ramps
const HEAT_STOPS = [
  { stop: 0.0, color: new THREE.Color('#1e293b') }, // Deep slate
  { stop: 0.25, color: new THREE.Color('#2b3a67') }, // Deep indigo
  { stop: 0.5, color: new THREE.Color('#1f7a8c') }, // Teal
  { stop: 0.75, color: new THREE.Color('#d9a426') }, // Warm amber
  { stop: 1.0, color: new THREE.Color('#fde725') }, // Bright Viridis yellow
];

const FLOOD_STOPS = [
  { stop: 0.0, color: new THREE.Color('#1e293b') }, // Dark slate
  { stop: 0.3, color: new THREE.Color('#2c4c7e') }, // Steel blue
  { stop: 0.6, color: new THREE.Color('#3891b8') }, // Bright cyan-blue
  { stop: 0.82, color: new THREE.Color('#a3b86c') }, // Cividis olive-gold
  { stop: 1.0, color: new THREE.Color('#fde047') }, // Bright gold
];

export function sampleRiskColor(risk, season, target = new THREE.Color()) {
  const stops = season === SEASONS.HEAT ? HEAT_STOPS : FLOOD_STOPS;
  const clamped = THREE.MathUtils.clamp(risk, 0, 1);

  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = stops[i];
    const b = stops[i + 1];
    if (clamped >= a.stop && clamped <= b.stop) {
      const localT = (clamped - a.stop) / (b.stop - a.stop);
      return target.copy(a.color).lerp(b.color, localT);
    }
  }
  return target.copy(stops[stops.length - 1].color);
}

export function getRiskTier(risk) {
  if (risk >= 0.75) return { label: 'Severe', key: 'severe' };
  if (risk >= 0.55) return { label: 'High', key: 'high' };
  if (risk >= 0.35) return { label: 'Moderate', key: 'moderate' };
  return { label: 'Low', key: 'low' };
}

export function getInspectorMetrics(block, season, year) {
  const risk = getBlockRisk(block, season, year);
  const tier = getRiskTier(risk);
  const homesAffected = Math.round(block.households * Math.pow(risk, 1.25));

  if (season === SEASONS.HEAT) {
    const peakTempC = (35.2 + risk * 11.4).toFixed(1);
    const annualDamageCr = (0.4 + Math.pow(risk, 1.8) * 14.5).toFixed(2);
    const residentSummary =
      risk >= 0.75
        ? `Severe urban heat island — ~${homesAffected} homes at high heat-stress risk`
        : risk >= 0.55
          ? `High summer heatwave exposure — ~${homesAffected} homes affected`
          : risk >= 0.35
            ? `Moderate afternoon heat buildup — ~${homesAffected} homes exposed`
            : `Low heat stress — shaded street canopy buffers ~${homesAffected} homes`;

    return {
      risk,
      tier,
      residentSummary,
      primaryLabel: 'Projected Peak Temp',
      primaryValue: `${peakTempC} °C`,
      riskIndex: risk.toFixed(2),
      annualDamage: `₹ ${annualDamageCr} Cr`,
    };
  }

  const floodDepthCm = Math.round(risk * 145);
  const annualDamageCr = (0.3 + Math.pow(risk, 1.9) * 18.2).toFixed(2);
  const residentSummary =
    risk >= 0.75
      ? `Severe monsoon waterlogging risk — ~${homesAffected} homes affected`
      : risk >= 0.55
        ? `High monsoon waterlogging risk — ~${homesAffected} homes affected`
        : risk >= 0.35
          ? `Moderate street-level pooling — ~${homesAffected} homes impacted`
          : `Low drainage overflow risk — ~${homesAffected} homes near minor drains`;

  return {
    risk,
    tier,
    residentSummary,
    primaryLabel: 'Projected Flood Depth',
    primaryValue: `${floodDepthCm} cm`,
    riskIndex: risk.toFixed(2),
    annualDamage: `₹ ${annualDamageCr} Cr`,
  };
}
