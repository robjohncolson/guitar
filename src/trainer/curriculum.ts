export interface Cue {
  beat: number;
  string: number;
  fret: number;
  length: number;
  damp?: boolean;
  accent?: boolean;
}
export interface Lesson {
  id: string;
  stage: number;
  title: string;
  goal: string;
  theory: string;
  technique: string;
  create: string;
  startBpm: number;
  maxBpm: number;
  beats: number;
  beatsPerBar?: number;
  notes: Cue[];
  rhythmOnly?: boolean;
  byEar?: boolean;
}
export const stages = [
  'Find the pulse',
  'Connect your hands',
  'Shape a phrase',
  'Hear the harmony',
  'Build a groove',
  'Play independently',
  'Open strings',
  'First frets',
  'One finger at a time',
  'Arpeggio flow',
  'Bass then melody',
  'Toward Gymnopedie',
];
export const openStrings = [64, 59, 55, 50, 45, 40]; // strings 1 (thin E) through 6 (thick E)
export const cueMidi = (cue: Cue) => openStrings[cue.string - 1] + cue.fret;
const n = (beat: number, string = 5, fret = 0, length = 0.75, extra: Partial<Cue> = {}): Cue => ({
  beat,
  string,
  fret,
  length,
  ...extra,
});
export const lessons: Lesson[] = [
  {
    id: 'pulse',
    stage: 0,
    title: 'Leave some space',
    goal: 'Pluck open A on 1 and 3. Keep counting through the spaces.',
    theory: 'A beat keeps moving even when you do not play. These spaces allow the string to ring.',
    technique:
      'String 5 is the second-thickest string. Pluck once with a small, relaxed movement. Fret 0 means open: no fretting finger.',
    create: 'Keep the same pulse and choose which beats to leave empty.',
    startBpm: 50,
    maxBpm: 100,
    beats: 8,
    notes: [n(0), n(2), n(4), n(6)],
  },
  {
    id: 'quarters',
    stage: 0,
    title: 'Four even steps',
    goal: 'Play one open A on each beat. Give beat 1 a gentle accent.',
    theory: 'Four quarter notes fill a bar of 4/4. An accent helps us hear where the bar begins.',
    technique:
      'Keep the pick close to the string. If you fingerpick, alternate index and middle fingers gently. The app hears timing, not which finger you used.',
    create: 'Move your accent to beat 3 and listen to the difference.',
    startBpm: 55,
    maxBpm: 110,
    beats: 8,
    notes: Array.from({ length: 8 }, (_, i) => n(i, 5, 0, 0.65, { accent: i % 4 === 0 })),
  },
  {
    id: 'two-notes',
    stage: 1,
    title: 'A small conversation',
    goal: 'Alternate A and C on string 5, with two beats for each change.',
    theory: 'A to C is a minor third. This little interval is part of the sound of A minor.',
    technique:
      'For C, place your ring finger just behind fret 3 on string 5. Use enough pressure for a clear note; release for open A.',
    create: 'Make a four-note answer using only A and C.',
    startBpm: 50,
    maxBpm: 100,
    beats: 8,
    notes: [n(0), n(2, 5, 3), n(4), n(6, 5, 3)],
  },
  {
    id: 'crossing',
    stage: 1,
    title: 'Across two strings',
    goal: 'Move between open A and open D without adding extra plucks.',
    theory: 'A to D is a fourth. Listen to the jump before watching your hands.',
    technique:
      'A is string 5; D is string 4. Move a short distance with your picking hand. Gently quiet the previous string as you switch so each note is separate.',
    create: 'Reverse the order: begin on D and answer on A.',
    startBpm: 50,
    maxBpm: 100,
    beats: 8,
    notes: [n(0), n(1, 4), n(2), n(3, 4), n(4, 4), n(5), n(6, 4), n(7)],
  },
  {
    id: 'rests',
    stage: 2,
    title: 'Make the silence',
    goal: 'Play two short notes, then stop the strings for two beats.',
    theory:
      'A rest asks for silence. Here, unlike the first lesson, the notes should stop rather than ring through the gap.',
    technique:
      'After each short note, gently touch the ringing string with your picking hand. Do not strike it again to mute it.',
    create: 'Try the same phrase with a longer final silence.',
    startBpm: 50,
    maxBpm: 90,
    beats: 8,
    notes: [
      n(0, 5, 0, 0.75, { damp: true }),
      n(1, 5, 3, 0.75, { damp: true }),
      n(4, 5, 0, 0.75, { damp: true }),
      n(5, 5, 3, 0.75, { damp: true }),
    ],
  },
  {
    id: 'phrase',
    stage: 2,
    title: 'A beginning and an ending',
    goal: 'Play A–C–E, then let the ending breathe.',
    theory: 'A phrase can have a beginning, a high point and an ending. A–C–E also spells an A minor chord.',
    technique:
      'A: string 5 open. C: string 5 fret 3. E: string 4 fret 2, with your middle finger. Prepare the next finger during the space.',
    create: 'Answer A–C–E with E–C–A, or invent another ending.',
    startBpm: 50,
    maxBpm: 100,
    beats: 8,
    notes: [n(0), n(1, 5, 3), n(2, 4, 2, 1.5), n(4, 4, 2), n(5, 5, 3), n(6, 5, 0, 1.5)],
  },
  {
    id: 'minor',
    stage: 3,
    title: 'Inside A minor',
    goal: 'Pick the notes of A minor separately: A, C and E.',
    theory: 'A is the root, C the minor third and E the fifth. Playing chord tones one at a time makes an arpeggio.',
    technique:
      'Use the same three positions as the phrase lesson. Keep each attack distinct. The ear checks individual notes; it cannot certify a whole strummed chord.',
    create: 'Record an A minor arpeggio, loop it, and sing or play a two-note melody over it.',
    startBpm: 55,
    maxBpm: 110,
    beats: 8,
    notes: [n(0), n(1, 5, 3), n(2, 4, 2), n(3, 5, 3), n(4), n(5, 5, 3), n(6, 4, 2), n(7, 5, 3)],
  },
  {
    id: 'major',
    stage: 3,
    title: 'One fret changes the colour',
    goal: 'Raise C to C♯ and hear A major: A–C♯–E.',
    theory:
      'A major has a major third, C♯, instead of C. The root and fifth stay A and E. Listen to both demonstrations.',
    technique:
      'C♯ is string 5 fret 4. Use your little finger if comfortable. Compare with C at fret 3 without changing your picking rhythm.',
    create: 'Play one A minor phrase, then answer it in A major.',
    startBpm: 50,
    maxBpm: 100,
    beats: 8,
    notes: [n(0), n(1, 5, 4), n(2, 4, 2, 1.5), n(4), n(5, 5, 4), n(6, 4, 2, 1.5)],
  },
  {
    id: 'offbeats',
    stage: 4,
    title: 'Find the and',
    goal: 'Count 1-and-2-and-3-and-4-and. Place the shorter notes on the and.',
    theory: 'Eighth notes divide a beat in two. An offbeat can give a simple repeated note a different feel.',
    technique:
      'Use open A so you can focus on time. Keep your movement even through gaps; the picking direction is your choice.',
    create: 'Keep the same rhythm and choose A or C for each attack.',
    startBpm: 50,
    maxBpm: 100,
    beats: 8,
    notes: [n(0), n(1.5), n(2), n(3.5), n(4), n(4.5), n(6), n(7.5, 5, 0, 0.35)],
  },
  {
    id: 'strum',
    stage: 4,
    title: 'A quiet strumming groove',
    goal: 'Gently mute the strings and strum the shown rhythm. Timing only.',
    theory:
      'A strumming pattern is a rhythm that can carry many chords. Learn the movement and pulse before adding a chord change.',
    technique:
      'Rest your fretting fingers lightly across the strings. Make a gentle down/up motion. Later, try Em then Am; chord quality is a listening self-check here.',
    create: 'Use the pattern on two comfortable chords, changing once per bar.',
    startBpm: 55,
    maxBpm: 110,
    beats: 8,
    rhythmOnly: true,
    notes: [n(0), n(1), n(1.5), n(2.5), n(3), n(4), n(5), n(5.5), n(6.5), n(7)],
  },
  {
    id: 'fingerpick',
    stage: 4,
    title: 'Bass and a small melody',
    goal: 'Alternate A and C bass notes with the higher E. Let it feel like accompaniment.',
    theory: 'A repeated bass can anchor a changing upper voice. These notes all belong to A minor.',
    technique:
      'Try thumb on string 5 and index on string 4. Fretted C uses string 5 fret 3; E uses string 4 fret 2. Choose a relaxed hand position and listen for an even upper line.',
    create: 'Loop these four bars and play a simple A–C melody over the recording.',
    startBpm: 50,
    maxBpm: 100,
    beats: 16,
    notes: Array.from({ length: 4 }, (_, bar) => [
      n(bar * 4),
      n(bar * 4 + 1, 4, 2),
      n(bar * 4 + 2, 5, 3),
      n(bar * 4 + 3, 4, 2),
    ]).flat(),
  },
  {
    id: 'ear',
    stage: 5,
    title: 'Listen, remember, answer',
    goal: 'Listen to the phrase, then play it without moving note cues.',
    theory:
      'Hearing the direction of a melody helps you find it on the guitar. This phrase rises G–A–B, then comes back to A.',
    technique:
      'G: string 3 open. A: string 3 fret 2. B: string 2 open. Use the preview if you need it; then try looking away.',
    create: 'Answer with your own four-note melody using G, A and B.',
    startBpm: 50,
    maxBpm: 100,
    beats: 8,
    byEar: true,
    notes: [n(0, 3), n(2, 3, 2), n(4, 2), n(6, 3, 2)],
  },
  {
    id: 'transfer',
    stage: 5,
    title: 'Take the idea somewhere new',
    goal: 'Play a C major arpeggio: C–E–G. Bring the same phrase shape to a new root.',
    theory:
      'C, E and G are root, major third and fifth of C major. The interval pattern matches A major even though the notes and positions change.',
    technique:
      'C: string 5 fret 3. E: string 4 fret 2. G: string 3 open. Keep movements small and prepare the next string before its beat.',
    create: 'Record C–E–G, then make a contrasting answer. End on C when you want it to feel settled.',
    startBpm: 50,
    maxBpm: 110,
    beats: 8,
    notes: [n(0, 5, 3), n(1, 4, 2), n(2, 3, 0, 1.5), n(4, 3), n(5, 4, 2), n(6, 5, 3, 1.5)],
  },
  {
    id: 'open-six',
    stage: 6,
    title: 'All six open strings',
    goal: 'Visit each open string once, from the thickest to the thinnest, and let every one ring.',
    theory:
      'In standard tuning the open strings are E, A, D, G, B and E. Walking down them one at a time helps your ear learn the shape of the whole fretboard.',
    technique:
      'Begin on string 6, the thickest, and move toward string 1, the thinnest. Keep each pluck small and let the string ring until the next one sounds.',
    create: 'Play the six open strings in the other direction and notice how the last note feels different.',
    startBpm: 50,
    maxBpm: 80,
    beats: 8,
    notes: [n(0, 6), n(1, 5), n(2, 4), n(3, 3), n(4, 2), n(5, 1)],
  },
  {
    id: 'first-frets',
    stage: 7,
    title: 'The first three frets',
    goal: 'Use the first three frets of string 1, then walk back down the same path.',
    theory:
      'The first fret raises the open note by one step. Fret 2 and fret 3 continue upward, so a short climb on one string makes a small scale.',
    technique:
      'String 1 is the thinnest string. Press just behind each fret with enough pressure for a clear note, then release back to open.',
    create: 'Make a short melody on the same string using frets 1, 2 and 3 in any order.',
    startBpm: 50,
    maxBpm: 80,
    beats: 8,
    notes: [n(0, 1, 0), n(1, 1, 1), n(2, 1, 2), n(3, 1, 3), n(4, 1, 2), n(5, 1, 1), n(6, 1, 0), n(7, 1, 0)],
  },
  {
    id: 'chromatic-one',
    stage: 8,
    title: 'One string, four frets',
    goal: 'Climb frets 1 to 4 on string 4, then return to the open string.',
    theory:
      'Each fret is one semitone. Moving up four frets on one string and back gives a small four-step pattern your fingers can learn as a group.',
    technique:
      'String 4 is the D string. Let your fingers fall in order, one per fret, and keep the fretting hand relaxed as you descend.',
    create: 'Try the same four-fret group on the string next to it and compare the sound.',
    startBpm: 50,
    maxBpm: 80,
    beats: 8,
    notes: [n(0, 4, 1), n(1, 4, 2), n(2, 4, 3), n(3, 4, 4), n(4, 4, 3), n(5, 4, 2), n(6, 4, 1), n(7, 4, 0)],
  },
  {
    id: 'chromatic-cross',
    stage: 8,
    title: 'The same fret, next string',
    goal: 'Hold one fret and move between string 4 and string 3, then step up a fret.',
    theory:
      'The same fret on a neighbouring string gives a new pitch. Crossing strings at a steady fret helps your fretting hand settle while your picking hand moves.',
    technique:
      'Keep the fretting finger close to the string and let the picking hand move only a short distance. Stay relaxed as the fret number changes.',
    create: 'Choose two frets and make your own pattern that crosses between the two strings.',
    startBpm: 50,
    maxBpm: 80,
    beats: 8,
    notes: [n(0, 4, 1), n(1, 3, 1), n(2, 4, 2), n(3, 3, 2), n(4, 4, 3), n(5, 3, 3), n(6, 4, 4), n(7, 3, 1)],
  },
  {
    id: 'waltz-arp',
    stage: 9,
    title: 'A slow three-note pattern',
    beatsPerBar: 3,
    goal: 'Let a three-note pattern repeat across two bars of three beats.',
    theory:
      'A waltz counts three beats to a bar. A repeating three-note figure fits that pulse naturally and gives the music a gentle sway.',
    technique:
      'D: string 4 open. F♯: string 4 fret 4. A: string 3 fret 2. Keep each note separate and let the pattern breathe with the bar.',
    create: 'Keep the three-beat pulse and invent a different three-note figure on the same strings.',
    startBpm: 50,
    maxBpm: 80,
    beats: 6,
    notes: [n(0, 4, 0), n(1, 4, 4), n(2, 3, 2), n(3, 4, 0), n(4, 4, 4), n(5, 3, 2)],
  },
  {
    id: 'dyad-stagger',
    stage: 10,
    title: 'Bass, then a higher note',
    beatsPerBar: 3,
    goal: 'Place a low note on beat 1, then answer it with a higher note on the next beat.',
    theory:
      'A low bass note followed by a higher note gives the ear two layers at once. Played one after the other in three beats, it suggests a gentle waltz accompaniment.',
    technique:
      'A: string 5 open. E: string 1 open. B: string 2 open. Low E: string 6 open. Play each note on its own; the ear hears one pitch at a time.',
    create: 'Make your own bass-then-melody pair, keeping the low note on beat 1.',
    startBpm: 50,
    maxBpm: 80,
    beats: 6,
    notes: [n(0, 5, 0), n(1, 1, 0), n(2, 2, 0), n(3, 6, 0), n(4, 1, 0), n(5, 2, 1)],
  },
  {
    id: 'gym-dmaj7',
    stage: 11,
    title: 'A Dmaj7 colour',
    beatsPerBar: 3,
    goal: 'Walk through the notes of a Dmaj7 shape one at a time, in three beats.',
    theory:
      'Dmaj7 is one of the colours of Gymnopédie No. 1. Its notes are D, F♯, A and C♯, played here one after another rather than together.',
    technique:
      'D: string 4 open. F♯: string 4 fret 4. A: string 3 fret 2. C♯: string 2 fret 2. Keep each attack even across the three beats.',
    create: 'Play the same notes in a different order and listen for how the colour shifts.',
    startBpm: 50,
    maxBpm: 80,
    beats: 6,
    notes: [n(0, 4, 0), n(1, 4, 4), n(2, 3, 2), n(3, 2, 2), n(4, 3, 2), n(5, 4, 4)],
  },
  {
    id: 'gym-gmaj7',
    stage: 11,
    title: 'A Gmaj7 colour',
    beatsPerBar: 3,
    goal: 'Walk through the notes of a Gmaj7 shape one at a time, in three beats.',
    theory:
      'Gmaj7 is another colour of Gymnopédie No. 1. Its notes are G, B, D and F♯, played here one after another rather than together.',
    technique:
      'G: string 3 open. B: string 2 open. D: string 2 fret 3. F♯: string 1 fret 2. Let every note ring clearly and keep the three-beat sway.',
    create: 'Repeat the shape a little slower and let each new colour settle before moving on.',
    startBpm: 50,
    maxBpm: 80,
    beats: 6,
    notes: [n(0, 3, 0), n(1, 2, 0), n(2, 2, 3), n(3, 1, 2), n(4, 2, 3), n(5, 2, 0)],
  },
  {
    id: 'gym-waltz',
    stage: 11,
    title: 'Two colours in a waltz',
    beatsPerBar: 3,
    goal: 'Move between a Dmaj7 colour and a Gmaj7 colour across four gentle bars.',
    theory:
      'Gymnopédie No. 1 drifts between colours like these. Here Dmaj7 and Gmaj7 alternate over a three-beat waltz, with each note played on its own.',
    technique:
      'Dmaj7: D, A, C♯. Gmaj7: G, B, F♯. Keep the bass note of each bar soft and let the upper notes answer. Play one pitch at a time.',
    create: 'Let the four bars loop and hum a slow line above them in your own time.',
    startBpm: 50,
    maxBpm: 80,
    beats: 12,
    notes: [
      n(0, 4, 0),
      n(1, 3, 2),
      n(2, 2, 2),
      n(3, 3, 0),
      n(4, 2, 0),
      n(5, 1, 2),
      n(6, 4, 0),
      n(7, 4, 4),
      n(8, 3, 2),
      n(9, 3, 0),
      n(10, 2, 3),
      n(11, 2, 0),
    ],
  },
];
export const lessonById = (id: string) => lessons.find((lesson) => lesson.id === id) ?? lessons[0];
