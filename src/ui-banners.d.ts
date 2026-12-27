export type EventBannerType =
  | "SIX"
  | "FOUR"
  | "WICKET"
  | "WIDE"
  | "WIN"
  | "LOSS"
  | "TIE";

export function mountEventBanners(host: HTMLElement | null): HTMLElement | null;
export function showEventBanner(
  type: EventBannerType,
  optionalSubtitle?: string,
): void;
export function clearEventBanners(): void;
export function destroyEventBanners(): void;

declare global {
  interface Window {
    showEventBanner?: typeof showEventBanner;
    clearEventBanners?: typeof clearEventBanners;
  }
}
