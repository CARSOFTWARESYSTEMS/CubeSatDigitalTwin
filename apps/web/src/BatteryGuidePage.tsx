// /subsystems/battery/build and /subsystems/battery/build/<lesson>: "How to build Battery Digital Twin for
// Satellite", the Battery Digital Twin's interactive engineering guide (overview and 39 lessons, routed in the page).
import { BatteryGuide, NavProvider } from "@cubetwin/experience";
import "../../../packages/experience/src/hardware/hardware.css";
import { siteNav } from "./shell";

export default function BatteryGuidePage() {
  return (
    <NavProvider render={(compact) => siteNav("/subsystems/battery", { compact, variant: "overlay" })}>
      <a className="ct-skip" href="#main">Skip to content</a>
      <BatteryGuide nav={siteNav("/subsystems/battery", { variant: "solid" })} />
    </NavProvider>
  );
}
