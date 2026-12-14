export const Z: Record<string, number>;
export const OCC_CAST: number;
export const OCC_BLOCK: number;

export function setFrame(w: number, h: number): void;
export function createRenderer(canvas: HTMLCanvasElement, opts?: Record<string, any>): any;

export function rampFrom(stops: number[], steps: number): number[];
export function mixRamps(
  ramps: ReadonlyArray<ArrayLike<number>>,
  lights: ReadonlyArray<ArrayLike<number>>,
  opts?: Record<string, any>
): number[][];
export function buildPalette(opts: { colors?: number[]; ramps: number[][] }): number[];
export function registerPalette(name: string, pal: number[]): void;
export function hexToLinear(hex: number): [number, number, number];
export function hexToOklab(hex: number): [number, number, number];
export function paletteBudget(spec: Record<string, any>, opts?: Record<string, any>): {
  count: number;
  left: number;
  colors: number[];
  twins: number;
  ok: boolean;
  message: string;
};

export function createBiped(opts: Record<string, any>): any;
export function createClothTail(opts: Record<string, any>): any;
export function liveStyle(opts: Record<string, any>): any;

export function createParticles(opts?: Record<string, any>): any;
export function createLamp(opts: Record<string, any>): any;
export function layerStack(...args: any[]): any;
export function bakeScene(opts: Record<string, any>): any;
export function bakeOcclusion(...args: any[]): void;
export function paintSurface(...args: any[]): any;
export function patternOf(...args: any[]): any;

export function formPlane(opts?: Record<string, any>): any;
export function formRelief(opts?: Record<string, any>): any;
export function formRound(opts?: Record<string, any>): any;
export function shapeDisc(...args: any[]): any;
export function shapeEllipse(...args: any[]): any;
export function shapeNoise(...args: any[]): any;
export function shapePoly(...args: any[]): any;
export function shapeRect(...args: any[]): any;
