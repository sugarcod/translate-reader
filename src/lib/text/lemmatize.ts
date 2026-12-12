import type { SourceLanguage } from '../languages';
import { fixFinalLetters } from './hebrew';

/*
 * Lightweight rule-based lemmatizers. They are intentionally conservative:
 * a wrong lemma is worse than returning the normalized surface form.
 * Input must already be normalized (see normalizeWord).
 */

const EN_IRREGULAR: Record<string, string> = {
  am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be', "isn't": 'be', "aren't": 'be', "wasn't": 'be', "weren't": 'be',
  has: 'have', had: 'have', having: 'have', "hasn't": 'have', "haven't": 'have', "hadn't": 'have',
  does: 'do', did: 'do', done: 'do', doing: 'do', "doesn't": 'do', "don't": 'do', "didn't": 'do',
  went: 'go', gone: 'go', goes: 'go', said: 'say', says: 'say', made: 'make', took: 'take', taken: 'take',
  came: 'come', saw: 'see', seen: 'see', knew: 'know', known: 'know', got: 'get', gotten: 'get', gave: 'give', given: 'give',
  found: 'find', thought: 'think', told: 'tell', became: 'become', left: 'leave', felt: 'feel', brought: 'bring',
  began: 'begin', begun: 'begin', kept: 'keep', held: 'hold', stood: 'stand', heard: 'hear', meant: 'mean', met: 'meet',
  ran: 'run', paid: 'pay', sat: 'sit', spoke: 'speak', spoken: 'speak', lay: 'lie', led: 'lead', grew: 'grow', grown: 'grow',
  lost: 'lose', fell: 'fall', fallen: 'fall', sent: 'send', built: 'build', understood: 'understand', drew: 'draw', drawn: 'draw',
  broke: 'break', broken: 'break', spent: 'spend', rose: 'rise', risen: 'rise', drove: 'drive', driven: 'drive', bought: 'buy',
  wore: 'wear', worn: 'wear', chose: 'choose', chosen: 'choose', wrote: 'write', written: 'write', ate: 'eat', eaten: 'eat',
  sang: 'sing', sung: 'sing', swam: 'swim', flew: 'fly', flown: 'fly', forgot: 'forget', forgotten: 'forget', slept: 'sleep',
  taught: 'teach', caught: 'catch', fought: 'fight', sought: 'seek', sold: 'sell', woke: 'wake', woken: 'wake', hid: 'hide', hidden: 'hide',
  shook: 'shake', shaken: 'shake', struck: 'strike', threw: 'throw', thrown: 'throw', won: 'win', wept: 'weep', dug: 'dig', fed: 'feed',
  children: 'child', men: 'man', women: 'woman', people: 'person', feet: 'foot', teeth: 'tooth', mice: 'mouse', geese: 'goose',
  lives: 'life', wives: 'wife', knives: 'knife', leaves: 'leaf', wolves: 'wolf', halves: 'half', selves: 'self', shelves: 'shelf',
  better: 'good', best: 'good', worse: 'bad', worst: 'bad', further: 'far', farther: 'far', less: 'little', least: 'little',
  me: 'i', us: 'we', him: 'he', her: 'she', them: 'they', an: 'a',
};

const EN_KEEP = new Set([
  'this', 'his', 'is', 'was', 'has', 'does', 'as', 'us', 'yes', 'its', 'thus', 'always', 'perhaps', 'news', 'series', 'species',
  'bus', 'gas', 'plus', 'less', 'unless', 'across', 'during', 'nothing', 'something', 'anything', 'everything', 'thing', 'king',
  'ring', 'sing', 'bring', 'spring', 'string', 'morning', 'evening', 'ceiling', 'wing', 'swing', 'sting', 'red', 'bed', 'need',
  'feed', 'seed', 'speed', 'indeed', 'hundred', 'sacred', 'naked', 'wicked', 'kindred', 'shed', 'wed', 'bled', 'fled', 'sled',
]);

const VOWELS = 'aeiouy';
const isVowel = (c: string | undefined) => !!c && VOWELS.includes(c);

function restoreEnStem(stem: string): string {
  // running → runn → run (doubled consonant)
  if (stem.length >= 3) {
    const a = stem[stem.length - 1];
    const b = stem[stem.length - 2];
    if (a === b && !isVowel(a) && !'lsz'.includes(a)) return stem.slice(0, -1);
  }
  // making → mak → make ; hoping → hop → hope (consonant-vowel-consonant short stems, excluding w/x/y endings)
  if (stem.length >= 2 && stem.length <= 4) {
    const c3 = stem[stem.length - 1];
    const c2 = stem[stem.length - 2];
    const c1 = stem[stem.length - 3];
    if (!isVowel(c3) && !'wxy'.includes(c3) && isVowel(c2) && (c1 === undefined || !isVowel(c1))) {
      if (['mak', 'tak', 'giv', 'liv', 'lov', 'mov', 'hop', 'hav', 'com', 'writ', 'driv', 'smil', 'tim', 'us', 'clos', 'los', 'hid', 'rid', 'bak', 'lik', 'shak', 'wak', 'ris', 'ag', 'car', 'sav', 'shar', 'star'].includes(stem)) {
        return stem === 'hav' ? 'have' : stem === 'star' ? 'stare' : stem + 'e';
      }
    }
  }
  if (/(?:at|iz|bl|siz|tl|dl|ok)$/.test(stem) && stem.length > 3) return stem + 'e';
  return stem;
}

export function lemmatizeEn(w: string): string {
  if (EN_IRREGULAR[w]) return EN_IRREGULAR[w];
  if (w.length <= 3 || EN_KEEP.has(w) || !/^[a-z'-]+$/.test(w)) return w;
  if (w.endsWith("'s")) return lemmatizeEn(w.slice(0, -2));
  if (w.endsWith("s'")) return lemmatizeEn(w.slice(0, -1));
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (w.endsWith('ied') && w.length > 4) return w.slice(0, -3) + 'y';
  if (/(?:sses|shes|ches|xes|zzes|oes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('ss') || w.endsWith('us') || w.endsWith('is')) return w;
  if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  if (w.endsWith('ing') && w.length > 5) {
    const stem = w.slice(0, -3);
    if (/[aeiouy]/.test(stem)) return restoreEnStem(stem);
  }
  if (w.endsWith('eed')) return w;
  if (w.endsWith('ed') && w.length > 4) {
    const stem = w.slice(0, -2);
    if (/[aeiouy]/.test(stem)) {
      if (w.endsWith('ated') || w.endsWith('ized') || w.endsWith('used') || w.endsWith('ased') || w.endsWith('ored')) return w.slice(0, -1);
      return restoreEnStem(stem);
    }
  }
  if (w.endsWith('ly') && w.length > 5 && !w.endsWith('ily')) return w.slice(0, -2);
  return w;
}

const DE_IRREGULAR: Record<string, string> = {
  bin: 'sein', bist: 'sein', ist: 'sein', sind: 'sein', seid: 'sein', war: 'sein', warst: 'sein', waren: 'sein', wart: 'sein', gewesen: 'sein', wäre: 'sein', wären: 'sein',
  habe: 'haben', hast: 'haben', hat: 'haben', habt: 'haben', hatte: 'haben', hatten: 'haben', hattest: 'haben', gehabt: 'haben', hätte: 'haben', hätten: 'haben',
  werde: 'werden', wirst: 'werden', wird: 'werden', werdet: 'werden', wurde: 'werden', wurden: 'werden', geworden: 'werden', würde: 'werden', würden: 'werden',
  kann: 'können', kannst: 'können', konnte: 'können', konnten: 'können', könnte: 'können', muss: 'müssen', musst: 'müssen', musste: 'müssen', mussten: 'müssen',
  will: 'wollen', willst: 'wollen', wollte: 'wollen', wollten: 'wollen', soll: 'sollen', sollte: 'sollen', sollten: 'sollen', darf: 'dürfen', durfte: 'dürfen',
  mag: 'mögen', mochte: 'mögen', möchte: 'mögen', möchten: 'mögen', weiß: 'wissen', weißt: 'wissen', wusste: 'wissen', gewusst: 'wissen',
  ging: 'gehen', gingen: 'gehen', gegangen: 'gehen', kam: 'kommen', kamen: 'kommen', gekommen: 'kommen', sah: 'sehen', sahen: 'sehen', gesehen: 'sehen', sieht: 'sehen',
  gab: 'geben', gaben: 'geben', gegeben: 'geben', gibt: 'geben', nahm: 'nehmen', nahmen: 'nehmen', genommen: 'nehmen', nimmt: 'nehmen', sprach: 'sprechen', spricht: 'sprechen', gesprochen: 'sprechen',
  stand: 'stehen', standen: 'stehen', gestanden: 'stehen', saß: 'sitzen', saßen: 'sitzen', gesessen: 'sitzen', lag: 'liegen', lagen: 'liegen', gelegen: 'liegen',
  fand: 'finden', fanden: 'finden', gefunden: 'finden', dachte: 'denken', dachten: 'denken', gedacht: 'denken', brachte: 'bringen', gebracht: 'bringen',
  hielt: 'halten', gehalten: 'halten', hält: 'halten', lief: 'laufen', läuft: 'laufen', gelaufen: 'laufen', schrieb: 'schreiben', geschrieben: 'schreiben', las: 'lesen', liest: 'lesen', gelesen: 'lesen',
  der: 'der', die: 'der', das: 'der', den: 'der', dem: 'der', des: 'der', ein: 'ein', eine: 'ein', einen: 'ein', einem: 'ein', einer: 'ein', eines: 'ein',
  mich: 'ich', mir: 'ich', dich: 'du', dir: 'du', ihn: 'er', ihm: 'er', uns: 'wir', euch: 'ihr',
};
const DE_KEEP = new Set(['aber', 'oder', 'immer', 'wieder', 'unter', 'über', 'hinter', 'oben', 'unten', 'heute', 'morgen', 'gestern', 'danke', 'bitte', 'gerne', 'alles', 'etwas', 'nichts', 'vater', 'mutter', 'bruder', 'schwester', 'tochter', 'wasser', 'zimmer', 'fenster', 'messer', 'lehrer', 'nun', 'man', 'wenn', 'denn', 'dann', 'wann', 'eben', 'neben', 'zwischen', 'leben', 'essen', 'morgens', 'abends', 'nachts', 'hause', 'ende', 'liebe']);

export function lemmatizeDe(w: string): string {
  if (DE_IRREGULAR[w]) return DE_IRREGULAR[w];
  if (w.length <= 4 || DE_KEEP.has(w)) return w;
  // past participle ge...t → ...en (gemacht → machen)
  const ge = /^ge([a-zäöüß]{3,})t$/.exec(w);
  if (ge && !w.endsWith('tt')) return ge[1] + 'en';
  // weak verb present: macht/machst → machen ; preterite machte → machen
  if (/(?:te|ten|test|tet)$/.test(w) && w.length > 6) return w.replace(/(?:te|ten|test|tet)$/, 'en');
  if (/st$/.test(w) && w.length > 5 && !/(?:ist|ast|ost|ust|est)$/.test(w)) return w.slice(0, -2) + 'en';
  // noun inflection: -ungen → -ung, -heiten → -heit, -keiten → -keit, -innen → -in
  if (/(?:ungen|heiten|keiten|schaften)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('innen')) return w.slice(0, -3);
  // adjective endings after common suffixes: schönes/kleinem → schön/klein
  const adj = /^(.{3,}(?:lich|ig|isch|bar|sam|haft))(?:e|en|em|er|es)$/.exec(w);
  if (adj) return adj[1];
  return w;
}

const FR_IRREGULAR: Record<string, string> = {
  suis: 'être', es: 'être', est: 'être', sommes: 'être', êtes: 'être', sont: 'être', étais: 'être', était: 'être', étions: 'être', étiez: 'être', étaient: 'être', été: 'être', sera: 'être', serait: 'être', fut: 'être', soit: 'être',
  ai: 'avoir', as: 'avoir', a: 'avoir', avons: 'avoir', avez: 'avoir', ont: 'avoir', avais: 'avoir', avait: 'avoir', avaient: 'avoir', eu: 'avoir', aura: 'avoir', aurait: 'avoir', eut: 'avoir',
  vais: 'aller', vas: 'aller', va: 'aller', allons: 'aller', allez: 'aller', vont: 'aller', allait: 'aller', ira: 'aller', irait: 'aller',
  fais: 'faire', fait: 'faire', faisons: 'faire', faites: 'faire', font: 'faire', faisait: 'faire', fera: 'faire', ferait: 'faire',
  dis: 'dire', dit: 'dire', disons: 'dire', dites: 'dire', disent: 'dire', disait: 'dire',
  peux: 'pouvoir', peut: 'pouvoir', pouvons: 'pouvoir', pouvez: 'pouvoir', peuvent: 'pouvoir', pouvait: 'pouvoir', pu: 'pouvoir', pourrait: 'pouvoir',
  veux: 'vouloir', veut: 'vouloir', voulons: 'vouloir', voulez: 'vouloir', veulent: 'vouloir', voulait: 'vouloir', voulu: 'vouloir', voudrait: 'vouloir',
  sais: 'savoir', sait: 'savoir', savons: 'savoir', savez: 'savoir', savent: 'savoir', savait: 'savoir', su: 'savoir',
  dois: 'devoir', doit: 'devoir', devons: 'devoir', devez: 'devoir', doivent: 'devoir', devait: 'devoir', dû: 'devoir',
  vois: 'voir', voit: 'voir', voyons: 'voir', voyez: 'voir', voient: 'voir', voyait: 'voir', vu: 'voir',
  viens: 'venir', vient: 'venir', venons: 'venir', venez: 'venir', viennent: 'venir', venait: 'venir', venu: 'venir', venue: 'venir',
  prends: 'prendre', prend: 'prendre', prenons: 'prendre', prenez: 'prendre', prennent: 'prendre', prenait: 'prendre', pris: 'prendre', prise: 'prendre',
  "l'": 'le', la: 'le', les: 'le', "d'": 'de', du: 'de', des: 'de', au: 'à', aux: 'à', "j'": 'je', "m'": 'me', "t'": 'te', "s'": 'se', "n'": 'ne', "c'": 'ce', "qu'": 'que', "jusqu'": 'jusque', "lorsqu'": 'lorsque', "puisqu'": 'puisque',
  une: 'un', yeux: 'œil', ciel: 'ciel', cieux: 'ciel', belle: 'beau', bel: 'beau', belles: 'beau', beaux: 'beau', nouvelle: 'nouveau', nouvel: 'nouveau', vieille: 'vieux', vieil: 'vieux',
};
const FR_KEEP = new Set(['vous', 'nous', 'dans', 'sans', 'sous', 'plus', 'moins', 'très', 'après', 'depuis', 'alors', 'toujours', 'jamais', 'mais', 'trois', 'temps', 'corps', 'fois', 'pays', 'gens', 'jours', 'puis', 'avec', 'chez', 'mois', 'bras', 'voix', 'prix', 'choix', 'paix', 'noix', 'croix', 'fils', 'souris', 'repas', 'tous', 'leurs', 'hier', 'mer', 'fer', 'cher', 'enfer', 'hiver', 'amer']);

export function lemmatizeFr(w: string): string {
  if (FR_IRREGULAR[w]) return FR_IRREGULAR[w];
  if (w.length <= 3 || FR_KEEP.has(w)) return w;
  if (w.endsWith('aux') && w.length > 4) return w.slice(0, -3) + 'al';
  if (w.endsWith('eaux')) return w.slice(0, -1);
  if (/(?:tion|sion|aison|ison|eon|illon|isson)s$/.test(w)) return w.slice(0, -1);
  // verb endings → infinitive in -er (first group, the vast majority)
  const verb = /^(.{3,}?)(?:aient|ions|iez|ais|ait|ons|ez|ent|ées|és|ée|é|era|erait|eront|erais)$/.exec(w);
  if (verb && !/(?:ment|ient)$/.test(w)) return verb[1] + 'er';
  if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  if (w.endsWith('x') && /(?:eux|oux)$/.test(w) && w.length > 5) return w;
  return w;
}

const HE_PREFIXES = ['וכש', 'וש', 'כש', 'וה', 'וב', 'ול', 'ומ', 'וכ', 'שה', 'שב', 'של', 'מה', 'לכ', 'ו', 'ה', 'ב', 'ל', 'מ', 'ש', 'כ'];
const HE_FUNCTION_WORDS = new Set(['של', 'את', 'על', 'עם', 'אל', 'זה', 'זאת', 'הוא', 'היא', 'הם', 'הן', 'אני', 'אתה', 'את', 'אנחנו', 'אתם', 'מה', 'מי', 'לא', 'כן', 'כל', 'גם', 'רק', 'אם', 'כי', 'אבל', 'או', 'עוד', 'כבר', 'היה', 'הייתה', 'היו', 'יש', 'אין', 'לו', 'לה', 'לי', 'לך', 'לנו', 'להם', 'בו', 'בה', 'בי', 'מאוד', 'שלום', 'הנה', 'למה', 'מתי', 'איך', 'איפה', 'כמו', 'לפני', 'אחרי', 'בין', 'תוך', 'ליד', 'שם', 'פה', 'כאן', 'הזה', 'הזאת', 'האלה']);

/**
 * Hebrew: strip one common proclitic prefix (ו, ה, ב, ל, מ, ש, כ and their combinations) and the
 * regular plural suffixes ים / ות, while keeping at least 3 letters of stem. Input has no niqqud.
 */
export function lemmatizeHe(w: string): string {
  if (w.length <= 3 || HE_FUNCTION_WORDS.has(w) || /[\u05F3\u05F4]/.test(w)) return w;
  let stem = w;
  for (const p of HE_PREFIXES) {
    if (stem.startsWith(p) && stem.length - p.length >= 3) {
      stem = stem.slice(p.length);
      break;
    }
  }
  if (stem.length >= 5 && stem.endsWith('ים')) stem = stem.slice(0, -2);
  else if (stem.length >= 5 && stem.endsWith('ות')) stem = stem.slice(0, -2) + (stem.endsWith('יות') ? 'ת' : 'ה');
  return fixFinalLetters(stem);
}

export function lemmatize(normalized: string, lang: SourceLanguage): string {
  switch (lang) {
    case 'en':
      return lemmatizeEn(normalized);
    case 'de':
      return lemmatizeDe(normalized);
    case 'fr':
      return lemmatizeFr(normalized);
    case 'he':
      return lemmatizeHe(normalized);
  }
}
