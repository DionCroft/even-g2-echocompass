import { describe, expect, it, vi } from "vitest";
import { AppLifecycle, type LifecycleEventTarget } from "../src/lifecycle/app-lifecycle";

class TrackingTarget implements LifecycleEventTarget {
  private readonly listeners = new Map<string, Set<EventListener>>();
  addEventListener(type: string, listener: EventListener): void {
    const listeners = this.listeners.get(type) ?? new Set<EventListener>();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }
  removeEventListener(type: string, listener: EventListener): void {
    this.listeners.get(type)?.delete(listener);
  }
  dispatch(type: string): void {
    this.listeners.get(type)?.forEach((listener) => listener(new Event(type)));
  }
  count(type: string): number { return this.listeners.get(type)?.size ?? 0; }
}

describe("Android WebView lifecycle", () => {
  it("coalesces duplicate suspend requests", async () => {
    const onSuspend = vi.fn(async () => undefined);
    const lifecycle = new AppLifecycle({ onSuspend, onResume: vi.fn(), onUnload: vi.fn() });
    await Promise.all([lifecycle.suspend(), lifecycle.suspend()]);
    expect(onSuspend).toHaveBeenCalledTimes(1);
  });

  it("coalesces duplicate resume requests", async () => {
    const onResume = vi.fn(async () => undefined);
    const lifecycle = new AppLifecycle({ onSuspend: vi.fn(), onResume, onUnload: vi.fn() });
    await lifecycle.suspend();
    await Promise.all([lifecycle.resume(), lifecycle.resume()]);
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(lifecycle.isSuspended).toBe(false);
  });

  it("does not resume unless previously suspended", async () => {
    const onResume = vi.fn();
    const lifecycle = new AppLifecycle({ onSuspend: vi.fn(), onResume, onUnload: vi.fn() });
    await lifecycle.resume();
    expect(onResume).not.toHaveBeenCalled();
  });

  it("attaches browser event listeners only once", () => {
    const windowTarget = new TrackingTarget();
    const documentTarget = new TrackingTarget();
    const lifecycle = new AppLifecycle(
      { onSuspend: vi.fn(), onResume: vi.fn(), onUnload: vi.fn() },
      { windowTarget, documentTarget }
    );
    lifecycle.attach();
    lifecycle.attach();
    expect(windowTarget.count("pageshow")).toBe(1);
    expect(documentTarget.count("visibilitychange")).toBe(1);
  });

  it("removes listeners on dispose", () => {
    const windowTarget = new TrackingTarget();
    const documentTarget = new TrackingTarget();
    const lifecycle = new AppLifecycle(
      { onSuspend: vi.fn(), onResume: vi.fn(), onUnload: vi.fn() },
      { windowTarget, documentTarget }
    );
    lifecycle.attach();
    lifecycle.dispose();
    expect(windowTarget.count("pagehide")).toBe(0);
    expect(documentTarget.count("visibilitychange")).toBe(0);
  });

  it("maps hidden visibility to suspension", async () => {
    const documentTarget = new TrackingTarget();
    const onSuspend = vi.fn();
    const lifecycle = new AppLifecycle(
      { onSuspend, onResume: vi.fn(), onUnload: vi.fn() },
      { documentTarget, windowTarget: new TrackingTarget(), isDocumentHidden: () => true }
    );
    lifecycle.attach();
    documentTarget.dispatch("visibilitychange");
    await Promise.resolve();
    expect(onSuspend).toHaveBeenCalledTimes(1);
  });
});
