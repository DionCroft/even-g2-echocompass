import { EventSourceType, OsEventTypeList } from "@evenrealities/even_hub_sdk";
import { describe, expect, it } from "vitest";
import type { EvenClient } from "../src/even/even-client";
import {
  bindEvenInputEvents,
  normalizeEvenHubInputEvent,
  normalizeEvenInputAction
} from "../src/even/input-events";

describe("Even input events", () => {
  it("normalizes string click aliases", () => {
    expect(normalizeEvenInputAction("tap")).toBe("single-press");
    expect(normalizeEvenInputAction("double_tap")).toBe("double-press");
  });

  it("recognizes CLICK_EVENT numeric zero", () => {
    expect(normalizeEvenHubInputEvent({ textEvent: { eventType: OsEventTypeList.CLICK_EVENT } })?.action)
      .toBe("single-press");
  });

  it("recognizes an undefined text/list CLICK_EVENT payload", () => {
    expect(normalizeEvenHubInputEvent({ textEvent: {} })?.action).toBe("single-press");
    expect(normalizeEvenHubInputEvent({ listEvent: {} })?.action).toBe("single-press");
  });

  it("does not treat an unrelated undefined system event as a click", () => {
    expect(normalizeEvenHubInputEvent({ sysEvent: {} })).toBeNull();
  });

  it("never treats IMU payloads as clicks", () => {
    expect(normalizeEvenHubInputEvent({ sysEvent: { imuData: { x: 1, y: 2, z: 3 } } })).toBeNull();
    expect(normalizeEvenHubInputEvent({
      sysEvent: { eventType: OsEventTypeList.IMU_DATA_REPORT }
    })).toBeNull();
  });

  it("maps swipe up and down to their distinct actions", () => {
    expect(normalizeEvenHubInputEvent({
      sysEvent: {
        eventType: OsEventTypeList.SCROLL_TOP_EVENT,
        eventSource: EventSourceType.TOUCH_EVENT_FROM_GLASSES_R
      }
    })).toEqual({ action: "swipe-up", source: "G2 right" });
    expect(normalizeEvenHubInputEvent({
      sysEvent: {
        eventType: OsEventTypeList.SCROLL_BOTTOM_EVENT,
        eventSource: EventSourceType.TOUCH_EVENT_FROM_RING
      }
    })).toEqual({ action: "swipe-down", source: "R1" });
  });

  it("maps double press to system exit rather than scan", () => {
    let inputHandler: (event: unknown) => void = () => undefined;
    let scanCount = 0;
    let exitCount = 0;
    const client = {
      onInput(handler: (event: unknown) => void) {
        inputHandler = handler;
        return () => undefined;
      }
    } as unknown as EvenClient;

    bindEvenInputEvents(client, {
      onSinglePress: () => { scanCount += 1; },
      onNextProfile: () => undefined,
      onNextSensitivity: () => undefined,
      onExit: () => { exitCount += 1; }
    });
    inputHandler({ sysEvent: { eventType: OsEventTypeList.DOUBLE_CLICK_EVENT } });

    expect(scanCount).toBe(0);
    expect(exitCount).toBe(1);
  });

  it("dispatches single press, profile and sensitivity controls once", () => {
    let inputHandler: (event: unknown) => void = () => undefined;
    const calls: string[] = [];
    const client = {
      onInput(handler: (event: unknown) => void) {
        inputHandler = handler;
        return () => undefined;
      }
    } as unknown as EvenClient;
    bindEvenInputEvents(client, {
      onSinglePress: () => { calls.push("scan"); },
      onNextProfile: () => { calls.push("profile"); },
      onNextSensitivity: () => { calls.push("sensitivity"); },
      onExit: () => { calls.push("exit"); }
    });

    inputHandler({ textEvent: {} });
    inputHandler({ sysEvent: { eventType: OsEventTypeList.SCROLL_TOP_EVENT } });
    inputHandler({ sysEvent: { eventType: OsEventTypeList.SCROLL_BOTTOM_EVENT } });

    expect(calls).toEqual(["scan", "profile", "sensitivity"]);
  });
});
