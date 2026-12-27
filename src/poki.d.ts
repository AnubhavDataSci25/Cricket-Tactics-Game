export interface AdBreakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
}

export function initPoki(): Promise<boolean>;
export function notifyGameLoadingFinished(): void;
export function gameplayStart(): void;
export function gameplayStop(): void;
export function commercialBreak(callbacks?: AdBreakCallbacks): Promise<void>;
export function rewardedBreak(callbacks?: AdBreakCallbacks): Promise<boolean>;
export function isAdPlaying(): boolean;
export function getPokiState(): {
  initialized: boolean;
  loadingFinishedSent: boolean;
  isGameplayActive: boolean;
  adInProgress: boolean;
};
export function _resetPokiForTests(): void;

declare global {
  interface Window {
    PokiSDK?: {
      init?: () => Promise<void>;
      gameLoadingFinished?: () => void;
      gameplayStart?: () => void;
      gameplayStop?: () => void;
      commercialBreak?: (onStart?: () => void) => Promise<void>;
      rewardedBreak?: (onStart?: () => void) => Promise<boolean>;
    };
  }
}
