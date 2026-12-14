export interface Reference { id: string; cite: string; url?: string; status: string }
export const REFERENCES: readonly Reference[] = [];
export const referenceById = (id: string) => REFERENCES.find((r) => r.id === id) ?? null;
