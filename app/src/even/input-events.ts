import {
  EventSourceType,
  OsEventTypeList,
  type EvenHubEvent
} from "@evenrealities/even_hub_sdk";
import type { EvenClient } from "./even-client";

export type EvenInputAction = "single-press" | "double-press" | "swipe-up" | "swipe-down";

export interface NormalizedInputEvent {
  readonly action: EvenInputAction;
  readonly source: "G2 right" | "G2 left" | "R1" | "Unknown";
}

export interface EvenInputHandlers {
  readonly onSinglePress: () => void;
  readonly onNextProfile: () => void;
  readonly onNextSensitivity: () => void;
  readonly onExit: () => void | Promise<void>;
  readonly onDiagnostic?: (event: NormalizedInputEvent) => void;
}

export function bindEvenInputEvents(evenClient: EvenClient, handlers: EvenInputHandlers): () => void {
  return evenClient.onInput((rawEvent) => {
    const event = normalizeEvenHubInputEvent(rawEvent);
    if (!event) {
      return;
    }
    handlers.onDiagnostic?.(event);
    switch (event.action) {
      case "single-press":
        handlers.onSinglePress();
        break;
      case "swipe-up":
        handlers.onNextProfile();
        break;
      case "swipe-down":
        handlers.onNextSensitivity();
        break;
      case "double-press":
        void handlers.onExit();
        break;
    }
  });
}

export function normalizeEvenHubInputEvent(rawEvent: unknown): NormalizedInputEvent | null {
  const stringAction = normalizeEvenInputAction(rawEvent);
  if (stringAction) {
    return { action: stringAction, source: "Unknown" };
  }
  if (!isRecord(rawEvent)) {
    return null;
  }
  const event = rawEvent as EvenHubEvent;
  const itemEvent = event.textEvent ?? event.listEvent;
  if (itemEvent) {
    // CLICK_EVENT is numeric zero. Some host payload normalisation drops zero,
    // so an otherwise valid text/list event with no type is still a tap.
    const eventType = itemEvent.eventType ?? OsEventTypeList.CLICK_EVENT;
    return actionFromType(eventType, "Unknown");
  }
  const systemEvent = event.sysEvent;
  if (!systemEvent || systemEvent.imuData || systemEvent.eventType === OsEventTypeList.IMU_DATA_REPORT) {
    return null;
  }
  if (systemEvent.eventType === undefined) {
    return null;
  }
  return actionFromType(systemEvent.eventType, sourceLabel(systemEvent.eventSource));
}

export function normalizeEvenInputAction(rawEvent: unknown): EvenInputAction | null {
  const value = readInputValue(rawEvent).toLowerCase().replace(/[\s_]+/g, "-");
  if (["single-press", "singlepress", "press", "tap", "button-press", "click"].includes(value)) {
    return "single-press";
  }
  if (["double-press", "doublepress", "double-tap", "doubletap"].includes(value)) {
    return "double-press";
  }
  if (["swipe-up", "swipeup", "up", "scroll-top"].includes(value)) {
    return "swipe-up";
  }
  if (["swipe-down", "swipedown", "down", "scroll-bottom"].includes(value)) {
    return "swipe-down";
  }
  return null;
}

function actionFromType(
  eventType: OsEventTypeList,
  source: NormalizedInputEvent["source"]
): NormalizedInputEvent | null {
  switch (eventType) {
    case OsEventTypeList.CLICK_EVENT:
      return { action: "single-press", source };
    case OsEventTypeList.SCROLL_TOP_EVENT:
      return { action: "swipe-up", source };
    case OsEventTypeList.SCROLL_BOTTOM_EVENT:
      return { action: "swipe-down", source };
    case OsEventTypeList.DOUBLE_CLICK_EVENT:
      return { action: "double-press", source };
    default:
      return null;
  }
}

function sourceLabel(source: EventSourceType | undefined): NormalizedInputEvent["source"] {
  switch (source) {
    case EventSourceType.TOUCH_EVENT_FROM_GLASSES_R:
      return "G2 right";
    case EventSourceType.TOUCH_EVENT_FROM_GLASSES_L:
      return "G2 left";
    case EventSourceType.TOUCH_EVENT_FROM_RING:
      return "R1";
    default:
      return "Unknown";
  }
}

function readInputValue(rawEvent: unknown): string {
  if (typeof rawEvent === "string") {
    return rawEvent;
  }
  if (!isRecord(rawEvent)) {
    return "";
  }
  return [rawEvent.action, rawEvent.type, rawEvent.gesture, rawEvent.name, rawEvent.event]
    .find((value): value is string => typeof value === "string") ?? "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
