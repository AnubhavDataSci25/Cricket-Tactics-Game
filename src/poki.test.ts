import { afterEach, describe, expect, it, vi } from "vitest";
import {
  _resetPokiForTests,
  commercialBreak,
  gameplayStart,
  gameplayStop,
  getPokiState,
  initPoki,
  notifyGameLoadingFinished,
  rewardedBreak,
} from "./poki.js";
import { safeStorage } from "./storage";

afterEach(() => {
  _resetPokiForTests();
  delete (globalThis as { window?: unknown }).window;
});

describe("Poki SDK wrapper", () => {
  it("handles missing PokiSDK (ad blocker) seamlessly", async () => {
    (globalThis as { window?: unknown }).window = {};
    const ok = await initPoki();
    expect(ok).toBe(false);
    expect(() => notifyGameLoadingFinished()).not.toThrow();
    expect(() => gameplayStart()).not.toThrow();
    expect(() => gameplayStop()).not.toThrow();
    expect(await rewardedBreak()).toBe(false);
  });

  it("recovers cleanly when PokiSDK.init() rejects", async () => {
    (globalThis as { window?: unknown }).window = {
      PokiSDK: {
        init: () => Promise.reject(new Error("blocked")),
      },
    };
    expect(await initPoki()).toBe(false);
    expect(getPokiState().initialized).toBe(false);
  });

  it("guards gameplayStart/gameplayStop and gameLoadingFinished from duplicates", () => {
    const start = vi.fn();
    const stop = vi.fn();
    const loaded = vi.fn();
    (globalThis as { window?: unknown }).window = {
      PokiSDK: {
        gameplayStart: start,
        gameplayStop: stop,
        gameLoadingFinished: loaded,
      },
    };
    notifyGameLoadingFinished();
    notifyGameLoadingFinished();
    expect(loaded).toHaveBeenCalledTimes(1);

    gameplayStop(); // already stopped -> no-op
    expect(stop).toHaveBeenCalledTimes(0);

    gameplayStart();
    gameplayStart(); // duplicate -> ignored
    expect(start).toHaveBeenCalledTimes(1);

    gameplayStop();
    gameplayStop(); // duplicate -> ignored
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("runs commercialBreak and always restores via onEnd even on failure", async () => {
    const onStart = vi.fn();
    const onEnd = vi.fn();
    (globalThis as { window?: unknown }).window = {
      PokiSDK: {
        commercialBreak: () => Promise.reject(new Error("no fill")),
      },
    };
    await commercialBreak({ onStart, onEnd });
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(getPokiState().adInProgress).toBe(false);
  });

  it("grants rewardedBreak reward only when SDK resolves true", async () => {
    (globalThis as { window?: unknown }).window = {
      PokiSDK: {
        rewardedBreak: () => Promise.resolve(false),
      },
    };
    expect(await rewardedBreak()).toBe(false);

    _resetPokiForTests();
    (globalThis as { window?: unknown }).window = {
      PokiSDK: {
        rewardedBreak: () => Promise.resolve(true),
      },
    };
    expect(await rewardedBreak()).toBe(true);
  });
});

describe("safeStorage", () => {
  it("falls back to in-memory storage when localStorage throws", () => {
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem() {
          throw new Error("SecurityError");
        },
        setItem() {
          throw new Error("SecurityError");
        },
        removeItem() {
          throw new Error("SecurityError");
        },
      },
    };
    safeStorage.setItem("k", "v");
    expect(safeStorage.getItem("k")).toBe("v");
    safeStorage.removeItem("k");
    expect(safeStorage.getItem("k")).toBeNull();
  });
});
