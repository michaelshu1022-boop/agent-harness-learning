// Pure spring & damping motion helpers following Anatomy motion.md craft rules
export function follow(current, target, dt, tau = 0.2, calm = false) {
  if (calm) return target
  const next = current + (target - current) * (1 - Math.exp(-dt / Math.max(tau, 0.001)))
  return Math.abs(target - next) < 0.004 ? target : next
}

// Sub-stepped damped spring: state = { x, v }
// Returns true when settled
export function stepSpring(state, target, dt, stiffness = 260, damping = 22, calm = false, substeps = 4) {
  if (calm) {
    state.x = target
    state.v = 0
    return true
  }
  const h = dt / substeps
  for (let i = 0; i < substeps; i++) {
    const accel = (target - state.x) * stiffness - state.v * damping
    state.v += accel * h
    state.x += state.v * h
  }
  if (Math.abs(target - state.x) < 0.002 && Math.abs(state.v) < 0.005) {
    state.x = target
    state.v = 0
    return true
  }
  return false
}

// Critically damped settle without overshoot: state = { x, v }
// Returns true while still moving
export function settleSpring(state, target, dt, seconds = 0.25, calm = false) {
  if (calm) {
    state.x = target
    state.v = 0
    return false
  }
  const w = 1 / Math.max(seconds, 0.01)
  const h = dt / 4
  for (let i = 0; i < 4; i++) {
    const a = w * w * (target - state.x) - 2 * w * state.v
    state.v += a * h
    state.x += state.v * h
  }
  if (Math.abs(target - state.x) < 0.0005 && Math.abs(state.v) < 0.0005) {
    state.x = target
    state.v = 0
    return false
  }
  return true
}

export function clamp(val, low, high) {
  return Math.min(high, Math.max(low, val))
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
