// /hardware: the Hardware Explorer (CT-REF-3U registry in 3D with the engineering inspector).
import { HardwareExplorer, NavProvider } from "@cubetwin/experience";
import "../../../packages/experience/src/hardware/hardware.css";
import { siteNav } from "./shell";

export default function HardwarePage() {
  return (
    <NavProvider render={(compact) => siteNav("/hardware", { compact, variant: "overlay" })}>
      <h1 className="ctk-visually-hidden">CubeSat Hardware Explorer</h1>
      <HardwareExplorer links={{ home: "/", platform: "/platform", docs: "/docs" }} nav={siteNav("/hardware", { position: "static", variant: "solid" })} />
    </NavProvider>
  );
}
