// /hardware: the Hardware Explorer (CT-REF-3U registry in 3D with the engineering inspector).
import { HardwareExplorer } from "@cubetwin/experience";
import "../../../packages/experience/src/hardware/hardware.css";

export default function HardwarePage() {
  return <HardwareExplorer links={{ home: "/", platform: "/platform", docs: "/docs" }} />;
}
