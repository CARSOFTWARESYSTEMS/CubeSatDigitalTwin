import type { RouteMeta } from "../../seo/routes";
import { engineFigures, num } from "../engine";
import { Article } from "../Layout";
import { Facts, Figure, ModelCard, Params, Refs, StatusPanel, Symbols, Table, Tex, TryIt } from "../ui";

export default function OrbitEclipse({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Orbital mechanics"
      h1="LEO orbit, Sun direction, beta angle and eclipse"
      model="orbit.circular.l1 · environment.sun.l1 · environment.eclipse.cylindrical.l1"
      lead={<p>Where a CubeSat is, where the Sun is, and whether Earth blocks the Sun: three small models give the geometry that every power and thermal calculation in CubeTwin starts from. This page states their equations, the reference orbit and the numbers the engine computes for it.</p>}
      status={<StatusPanel
        implemented={["Circular two-body orbit in closed form", "Sun direction: USNO ephemeris mode or a fixed β-angle mode", "Cylindrical Earth shadow with eclipse entry and exit located to 1 ms", "Artificial eclipse override, labelled as such", "Orbit view in the 3D platform"]}
        planned={["Numerical orbit with J2 nodal regression (L2/L3), so β drifts realistically over the year", "Eccentric orbits, drag", "Penumbra"]}
      />}
      facts={<Facts items={[
        ["Reference orbit", `circular, ${num(f.altitudeKm, 0)} km altitude, ${f.inclinationDeg}° inclination`],
        ["Orbital period", `${num(f.periodMin, 2)} min (engine)`],
        ["Orbital speed", `${num(f.speedKmS, 2)} km/s`],
        ["Longest eclipse", `${num(f.eclipseMinBeta0, 2)} min per orbit at β = 0°, ${num(f.eclipseFractionBeta0 * 100, 1)} % of the orbit`],
        ["No eclipse above", `|β| ≥ ${num(f.criticalBetaDeg, 2)}° at ${num(f.altitudeKm, 0)} km`],
      ]} />}
      figure={<Figure image="orbit" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <>
            <p>A <strong>low Earth orbit (LEO)</strong> is an orbit below about 2000 km altitude. CubeTwin's L1 orbit is a <strong>circular two-body orbit</strong>: Earth is a point mass (a sphere for shadow purposes), there is no drag, no J2 and no third body, and the orbit plane stays fixed in inertial space.</p>
            <p>The <strong>beta angle</strong> β is the angle between the Sun direction and the orbit plane. At β = 0° the Sun lies in the orbit plane and the eclipse is longest; as |β| grows the spacecraft passes further from Earth's shadow, until above a critical β there is no eclipse at all.</p>
            <p>An <strong>eclipse</strong> is the part of the orbit inside Earth's shadow. CubeTwin uses a cylindrical umbra of Earth's radius along the Sun line, with no penumbra.</p>
          </>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>Orbit geometry sets the two numbers that size a CubeSat's power system: how long the spacecraft is in sunlight to recharge, and how long it must survive on the battery in eclipse. It also sets how the incidence angle on each face changes around the orbit, which drives <a href="/docs/solar-array">solar power</a> and <a href="/docs/thermal-control">absorbed heat</a>.</p>,
        },
        {
          id: "hardware", title: "Hardware architecture and components",
          body: <p>No hardware: orbit, Sun and shadow are the environment. The spacecraft's <a href="/docs/attitude-control">attitude</a> is defined relative to this geometry (Sun-pointing, nadir-pointing, inertial).</p>,
        },
        {
          id: "principles", title: "Physical principles",
          body: <p>Newtonian two-body gravity gives a circular orbit with constant speed <Tex tex="v = \sqrt{\mu/a}" />. The Sun's apparent motion is computed from the U.S. Naval Observatory's approximate solar coordinates (about one arcminute). A point is in Earth's cylindrical shadow when it is on the night side and closer to the Earth–Sun line than Earth's radius.</p>,
        },
        {
          id: "model", title: "Mathematical model and units",
          body: <>
            <p><strong>Orbit.</strong> With <Tex tex="a = R_E + h" />, mean motion <Tex tex="n = \sqrt{\mu/a^3}" /> and argument of latitude <Tex tex="u(t) = u_0 + n t" />:</p>
            <Tex block tex="T = 2\pi\sqrt{a^3/\mu}" />
            <Tex block tex="\mathbf r = a\begin{bmatrix}\cos\Omega\cos u - \sin\Omega\sin u\cos i\\ \sin\Omega\cos u + \cos\Omega\sin u\cos i\\ \sin u\sin i\end{bmatrix},\qquad \hat h = \begin{bmatrix}\sin\Omega\sin i\\ -\cos\Omega\sin i\\ \cos i\end{bmatrix}" />
            <p><strong>Sun, β mode.</strong> With the ascending-node direction <Tex tex="\hat P = (\cos\Omega, \sin\Omega, 0)" />: <Tex tex="\hat s = \cos\beta\,\hat P + \sin\beta\,\hat h" />, constant in time. <strong>Ephemeris mode</strong> uses the USNO series with <Tex tex="D = JD - 2451545.0" />:</p>
            <Tex block tex="g = 357.529^\circ + 0.98560028^\circ D,\quad q = 280.459^\circ + 0.98564736^\circ D,\quad L = q + 1.915^\circ\sin g + 0.020^\circ\sin 2g" />
            <Tex block tex="\hat s = (\cos L,\ \cos\varepsilon\sin L,\ \sin\varepsilon\sin L),\qquad \sin\beta = \hat s\cdot\hat h" />
            <p><strong>Shadow.</strong> In shadow when <Tex tex="\mathbf r\cdot\hat s < 0" /> and <Tex tex="|\mathbf r - (\mathbf r\cdot\hat s)\hat s| < R_E" />. For a circular orbit this gives the eclipse fraction in closed form, derived in the specification:</p>
            <Tex block tex="f = \frac{1}{\pi}\arccos\!\left(\frac{\sqrt{h^2 + 2R_E h}}{a\cos\beta}\right),\qquad \text{no eclipse when } |\beta| \ge \beta^* = \arcsin\frac{R_E}{a}" />
            <Symbols rows={[
              ["\\mu", "Earth's gravitational parameter, 3.986004418 × 10¹⁴", "m³/s²"],
              ["R_E", "Earth radius in the spherical model, 6378137 (WGS 84 equatorial radius)", "m"],
              ["h,\\ a", "Altitude and orbit radius", "m"],
              ["i,\\ \\Omega,\\ u", "Inclination, right ascension of the ascending node, argument of latitude", "rad (deg in parameters)"],
              ["\\hat s,\\ \\hat h", "Sun unit vector and orbit-normal unit vector", "–"],
              ["\\beta", "Beta angle between Sun direction and orbit plane", "rad (deg in parameters)"],
              ["f,\\ T", "Eclipse fraction of the orbit; orbital period", "–, s"],
            ]} />
          </>,
        },
        {
          id: "behaviour", title: "System behaviour and operating conditions",
          body: <>
            <p>Eclipse duration per orbit at {num(f.altitudeKm, 0)} km, from the closed form (engine):</p>
            <Table head={["Beta angle", "Eclipse per orbit"]} rows={f.eclipseByBeta.map((e) => [`${e.beta}°`, `${num(e.minutes, 2)} min`])} />
            <p>The runtime does not rely on the closed form: it evaluates the shadow test at the ends of each sub-step and, when the state changes, bisects to 1 ms and splits the step there. The closed form is the independent check. Valid altitudes: 150–2000 km.</p>
            <Params rows={[["orbit.altitude", "Altitude"], ["orbit.inclination", "Inclination"], ["orbit.raan", "RAAN"], ["orbit.argumentOfLatitudeAtEpoch", "Argument of latitude at epoch"], ["environment.sunModel", "Sun model"], ["environment.betaAngle", "β angle (β mode)"], ["simulation.eclipseOverride", "Artificial eclipse override"]]} />
          </>,
        },
        {
          id: "interfaces", title: "Interfaces and dependencies",
          body: <p>Position <Tex tex="\mathbf r" /> and velocity feed the <a href="/docs/attitude-control">attitude modes</a> and the shadow test; the Sun direction and irradiance feed the <a href="/docs/solar-array">solar array</a> and the <a href="/docs/thermal-control">thermal model</a> (direct sunlight, albedo and Earth view factor). The coupling graph is on the <a href="/docs/simulation-engine">simulation engine</a> page.</p>,
        },
        {
          id: "failures", title: "Failure scenarios",
          body: <p>The environment has no failure modes, but its simplifications matter: without J2 the orbit plane does not precess, so in ephemeris mode β drifts unrealistically over multi-day runs. CubeTwin's reference scenarios therefore use a fixed β, and the artificial eclipse override exists for what-if studies and is labelled in every result.</p>,
        },
        {
          id: "fidelity", title: "Model fidelity, assumptions and limitations",
          body: <><ModelCard id="orbit.circular.l1" /><ModelCard id="environment.sun.l1" /><ModelCard id="environment.eclipse.cylindrical.l1" /></>,
        },
        {
          id: "evidence", title: "Verification and validation evidence",
          body: <p>Orbit: the period matches <Tex tex="2\pi\sqrt{a^3/\mu}" /> to relative 10⁻¹²; energy and angular momentum are conserved; an RK4 two-body propagator converges with observed order 4.04 and 4.02 over one orbit. Sun: ecliptic longitude at four USNO equinox and solstice instants within 0.03°. Eclipse: integrated shadow time from located events equals <Tex tex="fT" /> within 2 ms per transition for β from 0° to 70° and at 300, 500 and 1000 km; no events above β*; a 0.1 s brute-force scan agrees with the located times. No comparison with tracking data has been made.</p>,
        },
        { id: "references", title: "References", body: <Refs keys={["WGS 84", "USNO-Sun", "USNO-Seasons", "Rickman2023", "KoppLean2011"]} /> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/platform", label: "3D platform, orbit view", note: "Switch the view to Orbit and scrub the mission time through sunlight and eclipse.", cta: "docs_orbit_platform" },
            { href: "/research/orientation-energy-autonomy", label: "Research Study 14", note: "Change β and see the eclipse and the orbit-average power change.", cta: "docs_orbit_lesson" },
            { href: "/experiment/eclipse-survival", label: "Eclipse-survival experiment", note: "Eclipse after eclipse, from one orbit to 14 days.", cta: "docs_orbit_experiment" },
          ]} />,
        },
      ]}
    />
  );
}
