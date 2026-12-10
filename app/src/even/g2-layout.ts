import {
  CreateStartUpPageContainer,
  ImageContainerProperty,
  TextContainerProperty
} from "@evenrealities/even_hub_sdk";

export const G2_DISPLAY_WIDTH = 576;
export const G2_DISPLAY_HEIGHT = 288;

export const DIRECTION_CONTAINER_ID = 2;
export const DIRECTION_CONTAINER_NAME = "direction-view";
export const DIRECTION_CONTAINER_X = 168;
export const DIRECTION_CONTAINER_Y = 0;
export const DIRECTION_CONTAINER_WIDTH = 240;
export const DIRECTION_CONTAINER_HEIGHT = 120;

export const MAIN_CONTAINER_ID = 1;
export const MAIN_CONTAINER_NAME = "main";
export const MAIN_CONTAINER_X = 44;
export const MAIN_CONTAINER_Y = 124;
export const MAIN_CONTAINER_WIDTH = 488;
export const MAIN_CONTAINER_HEIGHT = 164;

export interface ContainerBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const DIRECTION_CONTAINER_BOUNDS: ContainerBounds = Object.freeze({
  x: DIRECTION_CONTAINER_X,
  y: DIRECTION_CONTAINER_Y,
  width: DIRECTION_CONTAINER_WIDTH,
  height: DIRECTION_CONTAINER_HEIGHT
});

export const MAIN_CONTAINER_BOUNDS: ContainerBounds = Object.freeze({
  x: MAIN_CONTAINER_X,
  y: MAIN_CONTAINER_Y,
  width: MAIN_CONTAINER_WIDTH,
  height: MAIN_CONTAINER_HEIGHT
});

export function createEchoCompassStartupPage(startupText: string): CreateStartUpPageContainer {
  return new CreateStartUpPageContainer({
    containerTotalNum: 2,
    textObject: [new TextContainerProperty({
      xPosition: MAIN_CONTAINER_X,
      yPosition: MAIN_CONTAINER_Y,
      width: MAIN_CONTAINER_WIDTH,
      height: MAIN_CONTAINER_HEIGHT,
      borderWidth: 0,
      borderColor: 0,
      borderRadius: 0,
      paddingLength: 0,
      containerID: MAIN_CONTAINER_ID,
      containerName: MAIN_CONTAINER_NAME,
      isEventCapture: 1,
      content: startupText
    })],
    // The image container is deliberately empty here. Raw PNG bytes are sent
    // only after the SDK confirms startup-page creation.
    imageObject: [new ImageContainerProperty({
      xPosition: DIRECTION_CONTAINER_X,
      yPosition: DIRECTION_CONTAINER_Y,
      width: DIRECTION_CONTAINER_WIDTH,
      height: DIRECTION_CONTAINER_HEIGHT,
      containerID: DIRECTION_CONTAINER_ID,
      containerName: DIRECTION_CONTAINER_NAME
    })]
  });
}

export function containersOverlap(left: ContainerBounds, right: ContainerBounds): boolean {
  return !(
    left.x + left.width <= right.x ||
    right.x + right.width <= left.x ||
    left.y + left.height <= right.y ||
    right.y + right.height <= left.y
  );
}
