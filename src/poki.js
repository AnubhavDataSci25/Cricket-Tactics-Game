/**
 * Safe Poki HTML5 SDK v2 wrapper for Cricket Tactics.
 * - Handles missing/blocked SDK (ad blockers, offline testing) gracefully.
 * - Guards gameplayStart() / gameplayStop() so duplicate consecutive events never fire.
 * - Guards gameLoadingFinished() so it fires at most once.
 * - Always restores audio/controls via finally after commercialBreak / rewardedBreak.
 */

let initialized = false;
let initPromise = null;
let loadingFinishedSent = false;
let isGameplayActive = false;
let adInProgress = false;

function getSdk() {
  if (typeof window === "undefined") return null;
  const sdk = window.PokiSDK;
  return sdk && typeof sdk === "object" ? sdk : null;
}

/**
 * Initialize PokiSDK safely with .then() / .catch() fallback.
 * Always resolves to true/false (never rejects).
 */
export async function initPoki() {
  if (typeof window !== "undefined" && window.pokiScript) await window.pokiScript;
  if (initPromise) return initPromise;
  const sdk = getSdk();
  if (!sdk || typeof sdk.init !== "function") {
    initialized = false;
    initPromise = Promise.resolve(false);
    return initPromise;
  }
  initPromise = Promise.resolve()
    .then(() => sdk.init())
    .then(() => {
      initialized = true;
      return true;
    })
    .catch(() => {
      // Ad blocker or offline environment: continue seamlessly
      initialized = false;
      return false;
    });
  return initPromise;
}

/**
 * Notify Poki that all 3D assets and procedural textures have finished loading.
 * Safe to call multiple times — fires at most once.
 */
export function notifyGameLoadingFinished() {
  if (loadingFinishedSent) return;
  loadingFinishedSent = true;
  const sdk = getSdk();
  if (!sdk || typeof sdk.gameLoadingFinished !== "function") return;
  try {
    sdk.gameLoadingFinished();
  } catch {
    // Ignore SDK errors when blocked
  }
}

/**
 * Signal active gameplay started.
 * Strictly guarded so consecutive calls never duplicate the event.
 */
export function gameplayStart() {
  if (isGameplayActive || adInProgress) return;
  isGameplayActive = true;
  const sdk = getSdk();
  if (!sdk || typeof sdk.gameplayStart !== "function") return;
  try {
    sdk.gameplayStart();
  } catch {
    // Ignore SDK errors
  }
}

/**
 * Signal active gameplay stopped (pause, end of over, wicket, game over, menu).
 * Strictly guarded so consecutive calls never duplicate the event.
 */
export function gameplayStop() {
  if (!isGameplayActive) return;
  isGameplayActive = false;
  const sdk = getSdk();
  if (!sdk || typeof sdk.gameplayStop !== "function") return;
  try {
    sdk.gameplayStop();
  } catch {
    // Ignore SDK errors
  }
}

/**
 * Trigger a Poki commercial break on a natural transition back into gameplay.
 * Mutes/locks via onStart() and always restores via onEnd().
 */
export async function commercialBreak({ onStart, onEnd } = {}) {
  if (adInProgress) return;
  gameplayStop();
  adInProgress = true;
  try {
    onStart?.();
    const sdk = getSdk();
    if (sdk && typeof sdk.commercialBreak === "function") {
      await sdk.commercialBreak(() => {
        onStart?.();
      });
    }
  } catch {
    // Never block gameplay if ad fails or is blocked
  } finally {
    adInProgress = false;
    onEnd?.();
  }
}

/**
 * Trigger a Poki rewarded video ad.
 * Resolves true ONLY when Poki confirms the reward should be granted.
 */
export async function rewardedBreak({ onStart, onEnd } = {}) {
  if (adInProgress) return false;
  gameplayStop();
  adInProgress = true;
  let granted = false;
  try {
    onStart?.();
    const sdk = getSdk();
    if (sdk && typeof sdk.rewardedBreak === "function") {
      const result = await sdk.rewardedBreak(() => {
        onStart?.();
      });
      granted = result === true;
    }
  } catch {
    granted = false;
  } finally {
    adInProgress = false;
    onEnd?.();
  }
  return granted;
}

export function isAdPlaying() {
  return adInProgress;
}

export function getPokiState() {
  return {
    initialized,
    loadingFinishedSent,
    isGameplayActive,
    adInProgress,
  };
}

/** Test-only helper to reset internal guards between unit tests. */
export function _resetPokiForTests() {
  initialized = false;
  initPromise = null;
  loadingFinishedSent = false;
  isGameplayActive = false;
  adInProgress = false;
}
