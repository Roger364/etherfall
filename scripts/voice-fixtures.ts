/** Shared French texts for the automated voice proofs. */
export const RICH_SOURCE = `Sol 1, cycle 1/12 : 4/4 colons, moral 70 %, R&D +30 %. Réserve 50 FE · 15 CR, −3 énergie. Les extracteurs de ferrite et de cristal tournent à pleine charge ; la biomasse alimente les serres et la cryo-pompe maintient l'eau à −0,6/cycle. Le réseau produit 42 unités d'énergie pour une demande de 38 ; aucun module hors ligne. La priorité reste la balise de saut : 180 points de recherche, puis six cycles d'alimentation.`;

export const SECOND_PARAGRAPH = `Population 4 sur 6, emplois 3 sur 4, défense 12. La prochaine menace arrive au sol 3 avec 24 points d'attaque : deux tourelles suffisent si le noyau reste relié. La ligne de recherche ouvre la xénologie neuronale, la fusion et la balise. Les colons consomment 1,2 eau et 1,4 nourriture par cycle ; un stock sous 10 déclenche l'alerte. Construisez une serre hydroponique sur la xénoflore, puis un laboratoire xéno adjacent à l'atterrisseur. Une ferme de cristal sur un gisement de richesse 3 rapporte 6 CR par cycle ; une fonderie de ferrite en rapporte 8. Gardez 25 FE et 15 CR pour la tourelle suivante.`;

export const LONG_SOURCE = `${RICH_SOURCE} ${SECOND_PARAGRAPH}`;

export const AB_SOURCE = `Sol 1, cycle 1/12 : 4/4 colons, moral 70 %, R&D +30 %. 50 FE · 15 CR, −3 énergie. La cryo-pompe tient l'eau à −0,6/cycle.`;

// Short line captured from the public page for the objective ASR proof. It
// exercises the French decimal comma, the minus sign, percentages and both
// resource abbreviations in one sentence.
export const ASR_SHORT_SOURCE = `Eau −0.6/cycle, moral 70.5 %, réserve 50 FE · 15 CR.`;

// Diagnostic line for the remaining lexicon forms: proper nouns, "IA",
// comparison symbols, plus/minus, multiplication, energy, abbreviations and
// decimal punctuation. It is synthesized through the same deployed Worker and
// transcribed by the same local Whisper model.
export const LEXICON_SOURCE = `Xylos-9, ÆTHERFALL, IA. Défense ≥ 5, moral ≤ 3, ±2, rendement ×1,25, apport +12⚡. R&D 50 FE · 15 CR, −0,6/cycle, 70,5 %.`;

export const SHORT_LINE = `Commandant, la liaison vocale est établie. Le noyau tient, les colons répondent.`;

export const RESUME_LINE = `Liaison restaurée. La voix d'ARIA reste active après le retour du son.`;
