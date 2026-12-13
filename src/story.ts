// All in-game text. Environmental storytelling: the ruins, the stones and the
// absorbed essences carry the tale of the one who fell.

export const INTRO_PARAGRAPHS = [
  'You were a drop of someone\u2019s grief, given form.',
  'She \u2014 the lantern-bearer, your maker, your only friend \u2014 fell at the heart of the ruins. The one who did it wears her silence like a crown.',
  'The wasteland took her. Take it back, one enemy at a time: eat what kills you, wear what it was.',
  'At the heart of the ruins waits the Hollow Crown. End it.',
];

export const FRAGMENTS: Record<string, string[]> = {
  crawler: [
    '\u2026the crawler remembers the scent of smoke and running feet.',
    '\u2026its last meal was berries. It never knew who planted them.',
    '\u2026the crawler was never dangerous. It only ever wanted cover.',
  ],
  wisp: [
    '\u2026the wisp hums a lullaby the lantern-bearer used to sing.',
    '\u2026it watched her climb the crown. It did not warn her.',
    '\u2026the wisp is sorry. The wisp is always sorry.',
  ],
  mossling: [
    '\u2026the mossling grew over her grave before you arrived.',
    '\u2026it only wanted to hold the shape of something warm.',
    '\u2026moss is patient. Grief is patienter.',
  ],
  sentry: [
    '\u2026the sentry\u2019s order was to protect. Its order-giver is dead.',
    '\u2026it forgot what mattered. It keeps guarding an empty road.',
    '\u2026rust is just iron remembering it was once a promise.',
  ],
  boss: [
    'The Hollow Crown turns its stolen light on you. \u201cYou wear her leftovers. You will wear ash.\u201d',
  ],
};

export const STONE_TEXT = 'The stone is warm. It remembers her arm. You rest too. (Progress saved \u2014 checkpoint set.)';

export const ENDING_PARAGRAPHS = [
  'The crown cracks. Inside there is only ash, and a lantern, unlit.',
  'You hold it close. Somewhere in you, a drop of grief stops weeping.',
  'Requiem.',
];

export const RECLAIM_TEXT =
  'You come apart. Your absorbed powers scatter with the wind of her death. Reclaim them \u2014 eat what took them.';