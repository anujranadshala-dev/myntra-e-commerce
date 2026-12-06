/** Escapes user input for use inside a RegExp, so "a.*" searches for the literal text "a.*". */
export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
