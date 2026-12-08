// /subsystems/battery: the Battery Digital Twin (workstream B, gate B1). The existing CT-REF-3U battery pack,
// operated by the circuit and BMS model; PyBaMM reference-cell experiments when a local research service runs.
import { BatteryTwin, NavProvider } from "@cubetwin/experience";
import "../../../packages/experience/src/hardware/hardware.css";
import { siteNav } from "./shell";

export default function BatteryTwinPage() {
  return (
    <NavProvider render={(compact) => siteNav("/subsystems/battery", { compact, variant: "overlay" })}>
      <BatteryTwin nav={siteNav("/subsystems/battery", { variant: "solid" })} />
    </NavProvider>
  );
}
