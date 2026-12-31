// Based on EchoSim (js/scenarios.js, commit e237e10), MIT, Copyright (c) 2026 Lasker Daemon; changed for Echoyon.
// See LICENSE-EchoSim and NOTICE.md.
//
// The two tables of EchoSim's wall-motion and dilated cases that the engine reads. (Their
// labels, ECG descriptions and teaching cues named the findings and are not kept.)

// where the injury vector of each territory points (electrophysiology.js)
export const RWMA_SCENARIOS = {
  septal: { stVec: [-0.25, -0.12, -0.50] },
  anteroseptal: { stVec: [0.15, -0.12, -0.55] },
  anterior: { stVec: [0.35, -0.10, -0.35] },
  lateral: { stVec: [0.50, -0.15, 0.30] },
  inferior: { stVec: [-0.12, 0.45, 0.04] },
  inferolateral: { stVec: [0.50, 0.55, 0.40] },
};
// relative wall thickness of each degree of the dilated heart
export const DCM_SEVERITIES = { borderline: { wallMul: 0.96 }, impaired: { wallMul: 0.90 }, severe: { wallMul: 0.82 } };

export function dcmSeverityOf(path = {}) {
  return Object.hasOwn(DCM_SEVERITIES, path.dcmSeverity) ? path.dcmSeverity : 'severe';
}

export function rwmaScenario(path = {}) {
  if (!path.rwma) return null;
  const region = typeof path.rwma === 'object' ? path.rwma.region : path.rwma;
  return RWMA_SCENARIOS[region === 'posterior' ? 'inferolateral' : region] || RWMA_SCENARIOS.septal;
}
