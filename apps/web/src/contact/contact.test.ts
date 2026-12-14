// The contact feature's acceptance criteria (owner's brief, 7 Dec 2026), checked on the rendered HTML.
import { describe, expect, it } from "vitest";
import { renderPage } from "../entry-server";
import { routeMeta } from "../seo/routes";
import { navKeyFor, SITE_LINKS } from "../../../../packages/experience/src/design/nav";
import { CONSULTATION_AREAS, CONTACT_COMPANY, WHATSAPP, WHATSAPP_MESSAGES, whatsappHref } from "./contact";

const unescape = (html: string) => html.replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const waLinks = (html: string) => [...unescape(html).matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g)].map((m) => m[1]!);

describe("Contact Us", () => {
  it("sits in the shared navigation immediately after Docs, and marks /contact as current", () => {
    const labels = SITE_LINKS.map((l) => l.label);
    expect(labels[labels.indexOf("Docs") + 1]).toBe("Contact Us");
    expect(SITE_LINKS.find((l) => l.label === "Contact Us")!.href).toBe("/contact");
    expect(navKeyFor("/contact/")).toBe("contact");
    expect(routeMeta("/contact")?.render).toBe("static");
  });

  it("builds wa.me links in the international format, the message encoded", () => {
    expect(WHATSAPP.e164).toMatch(/^91\d{10}$/);
    expect(WHATSAPP.display).toBe("+91 91082 06147");
    const href = whatsappHref(WHATSAPP_MESSAGES.researcher);
    expect(href.startsWith("https://wa.me/919108206147?text=")).toBe(true);
    expect(decodeURIComponent(href.split("?text=")[1]!)).toBe(WHATSAPP_MESSAGES.researcher);
    expect(WHATSAPP_MESSAGES.floating).toMatch(/CubeTwin/);
    expect(WHATSAPP_MESSAGES.floating).toMatch(/Satellite Digital Twin consultation/);
    for (const m of Object.values(WHATSAPP_MESSAGES)) expect(m).toMatch(/I would also like to request CubeTwin demo access\.$/);
    for (const m of Object.values(WHATSAPP_MESSAGES)) expect(m).toMatch(/^Hello EV\.ENGINEER team, /);
  });

  it("the home page keeps section 04 and adds the number, the pitch and both calls to action", () => {
    const home = unescape(renderPage("/"));
    expect(home).toMatch(/04 <span id="lp-researcher-title">Meet the Researcher<\/span>/);
    expect(home).toContain("Sudarshana Karkala");
    expect(home).toContain(WHATSAPP.display);
    expect(home).toContain("Discuss Satellite Digital Twin architecture, spacecraft systems engineering, digital twin development, simulation, and research collaboration.");
    expect(home).toContain("Contact Researcher on WhatsApp");
    expect(home).toContain("View Researcher Profile");
    expect(waLinks(home)).toContain(whatsappHref(WHATSAPP_MESSAGES.researcher));
  });

  it("the contact page lists the six consultation areas, the researcher's WhatsApp and the company's website, email and phone, apart", () => {
    const html = unescape(renderPage("/contact"));
    expect(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1]!.replace(/<[^>]+>/g, "")).toBe("Let's Discuss Your Satellite Digital Twin");
    expect(CONSULTATION_AREAS.map((a) => a.title)).toEqual([
      "Satellite Digital Twin Consultation", "CubeSat & Small Satellite Systems Engineering", "Satellite Architecture & Subsystem Modelling",
      "Digital Twin Simulation & Telemetry", "Space Systems Research & Development", "Engineering Collaboration & Strategic Partnerships",
    ]);
    for (const a of CONSULTATION_AREAS) expect(html).toContain(a.title);
    expect(html).toContain("Discuss Your Project on WhatsApp");
    expect(html).toContain("Engineering Strategy | Satellite & Space Systems | Digital Twins | Cybersecurity");
    expect(html).toContain(`<b class="ct-brand-name">Gamyaa</b> Aero Systems</h3>`); // the brand name a little stronger
    expect(html).toContain(`<p class="cx-desig"><b>${CONTACT_COMPANY.designation}</b></p>`); // not a link
    // The researcher's designation, in bold, links to EV.ENGINEER in a new tab (console and card).
    const desig = html.match(/<a href="https:\/\/www\.ev\.engineer"[^>]*>/g) ?? [];
    expect(desig.length).toBe(2);
    for (const a of desig) { expect(a).toContain('target="_blank"'); expect(a).toContain('rel="noopener"'); }
    expect(html).toContain("<b>EV.ENGINEER<sup>™</sup></b>");
    expect(html).toContain(`href="${CONTACT_COMPANY.siteUrl}" target="_blank" rel="noopener"`); // the company website
    expect(html).toContain(`href="mailto:gamyaa.aerosystems@gmail.com"`);
    expect(html).toContain(`href="tel:+919886643942"`);
    expect(html).toContain("+91 98866 43942");
    expect(html).not.toContain("gamyaa.in/aerosystems/contact"); // removed at the owner's request
    expect(html).toContain(`Visit <b class="ct-brand-name">Gamyaa</b> AeroSystems`);
    expect(html).toContain('aria-current="page"'); // Contact Us is the current destination
  });

  it("every page carries exactly one floating WhatsApp button, opening safely in a new tab", () => {
    for (const path of ["/", "/research", "/docs", "/docs/battery", "/about", "/contact", "/404"]) {
      const html = renderPage(path);
      const fabs = html.match(/<a class="ct-wa-fab"[^>]*>/g) ?? [];
      expect(fabs.length, path).toBe(1);
      expect(fabs[0], path).toMatch(/target="_blank"/);
      expect(fabs[0], path).toMatch(/rel="noopener noreferrer"/);
      expect(fabs[0], path).toMatch(/aria-label="[^"]*WhatsApp[^"]*"/);
      expect(unescape(fabs[0]!), path).toContain(whatsappHref(WHATSAPP_MESSAGES.floating));
      expect(html, path).toContain("Contact Researcher for Consultation");
    }
  });

  it("every external contact link opens in a new tab without an opener", () => {
    for (const path of ["/", "/contact"]) {
      for (const a of unescape(renderPage(path)).match(/<a [^>]*href="https:\/\/(?:wa\.me|www\.gamyaa\.in)[^"]*"[^>]*>/g) ?? []) {
        expect(a, path).toMatch(/target="_blank"/);
        expect(a, path).toMatch(/rel="noopener/);
      }
    }
  });
});
