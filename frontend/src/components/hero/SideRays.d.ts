import type { CSSProperties, JSX } from "react";

/** Tipos del componente SideRays.jsx (rayos de luz con WebGL2). */
export type SideRaysProps = {
  rayColor1?: string;
  rayColor2?: string;
  blend?: number;
  origin?: "top-right" | "top-left" | "bottom-right" | "bottom-left" | "right" | "left";
  speed?: number;
  intensity?: number;
  spread?: number;
  density?: number;
  sharpness?: number;
  tilt?: number;
  falloff?: number;
  glow?: number;
  saturation?: number;
  dust?: number;
  followMouse?: boolean;
  mouseInfluence?: number;
  intro?: boolean;
  lightMode?: boolean;
  opacity?: number;
  maxDevicePixelRatio?: number;
  scrollBoost?: number;
  response?: number;
  className?: string;
  style?: CSSProperties;
};
declare function SideRays(props: SideRaysProps): JSX.Element;
export default SideRays;
