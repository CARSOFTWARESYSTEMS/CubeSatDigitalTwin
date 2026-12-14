// The company name as a brand: "Gamyaa" a little stronger than the words around it, wherever it is written on a page.
// The look is .ct-brand-name in system.css. The official logo files are separate artwork and stay as they are.
import { Fragment } from "react";

/** A text with every "Gamyaa" (and its ™, when present) set as the brand name. Addresses such as gamyaa.in are left alone. */
export function BrandName({ children }: { children: string }) {
  return <>{children.split(/(Gamyaa™?)/).map((part, i) => (i % 2 ? <b key={i} className="ct-brand-name">{part}</b> : <Fragment key={i}>{part}</Fragment>))}</>;
}
