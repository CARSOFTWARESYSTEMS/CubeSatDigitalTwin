// What the Share panel sends. Kept apart from the panel so that it can be tested without a browser.

/** Given by the host site; without it a page has no Share button (a downloaded lab package has nothing to link to). */
export interface ShareInfo {
  /** The public address of the page, without a hash, e.g. https://cubetwin.ev.engineer/presentation */
  url: string;
  title: string;
  /** One sentence for the message. */
  text: string;
  /** The preview picture that chat apps show for the link. */
  picture?: string;
  /** Something the reader should know, such as a sign-in. */
  note?: string;
}

/** "slide 14" and "#14": the place where the viewer is. */
export interface ShareHere { label: string; hash: string }

export const shareUrl = (info: ShareInfo, here?: ShareHere | null) => info.url + (here?.hash ?? "");
const message = (info: ShareInfo, url: string) => `${info.title}. ${info.text}\n${url}`;

export const SHARE_TARGETS = [
  { id: "whatsapp", label: "WhatsApp", href: (i: ShareInfo, url: string) => `https://wa.me/?text=${encodeURIComponent(message(i, url))}` },
  { id: "linkedin", label: "LinkedIn", href: (_: ShareInfo, url: string) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}` },
  { id: "email", label: "E-mail", href: (i: ShareInfo, url: string) => `mailto:?subject=${encodeURIComponent(i.title)}&body=${encodeURIComponent(`${i.text}\n\n${url}`)}` },
] as const;
