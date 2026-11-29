# Recorded guitar test fixture

`guitar-plucks.wav` contains six edited plucks (G3, A3, B3, C4, D4, E4) from the [University of Iowa Musical Instrument Samples](https://theremin.music.uiowa.edu/MISguitar.html). Brian Penkrot played a Raimundo 118 acoustic guitar, recorded December 11, 2011 in an anechoic chamber with an Earthworks QTC40 microphone about five feet away.

The [collection's usage statement](https://theremin.music.uiowa.edu/MIS.html) permits downloading and using the samples for any project without restrictions. The recordings are not CREPE model assets and are not included in the deployed app.

Run `node scripts/vendor-guitar-fixture.mjs` to reproduce the fixture. Source URLs, original file hashes, detected source starts, and the generated WAV hash are in `guitar-plucks.json`. The script selects the first 550 ms of each source note, resamples 96 kHz mono to 48 kHz, normalizes peak level, and writes PCM16. Full source downloads stay in ignored `.cache/guitar-reference/`.

The browser test further trims and fades these plucks into annotated phrases with known attack/end times and rests. This exercises real recorded guitar through Chrome's microphone processing, AudioWorklet, and actual CREPE inference. It is an edited test sequence, not an unmodified live performance or a physical speaker-feedback test. Its detection scores apply to this fixture only.

# Recorded piano test fixture

`piano-notes.wav` holds twelve 1.5 s piano notes (D2, G2, A3, B3, C4, D♭4, D4, E4, G♭4, G4, G♭5, A5) from the [University of Iowa Musical Instrument Samples](https://theremin.music.uiowa.edu/MISpiano.html): a Steinway & Sons model B played mf, recorded in 2001 (same usage statement as above: any project, without restrictions). They cover the Gymnopédie left-hand chords and bass, its first melody notes, and the neighbouring pitches used as wrong notes. Tests mix them into takes with known timing.

Run `node scripts/vendor-piano-fixture.mjs` to reproduce it: it downloads the AIFF files into ignored `.cache/piano-reference/`, finds each hammer attack, low-passes at 10 kHz, resamples to 24 kHz mono and applies one gain to all notes so their recorded loudness relationships stay. URLs, source hashes and onsets are in `piano-notes.json`.

# Real recorded takes

`tests/fixtures/real-takes/` holds the regression harness for Robert's own continuous vocal and guitar recordings. No
audio ships there yet: each clip test skips until its WAV exists and its `manifest.json` entry says `"recorded"`. See
`tests/fixtures/real-takes/README.md` for the recording spec, the manifest fields and the human recording step.

Provenance rules are the same as here: record only public-domain material or the app's own course exercises (Vocal
Foundations and Guitar Foundations), never copyrighted music or another person's voice without permission. Those
recordings are test fixtures, not app assets, and are never served by the site.

# Gymnopédie No. 1 MIDI

`gymnopedie-1.mid` is the Mutopia Project's MIDI rendering of its public-domain LilyPond edition (piece 37, typeset by Evin Robertson; "Placed in the public domain by the typesetter"). It is the independent reference the piece file is compared with in `tests/piece-notation.test.ts`. MIDI cannot hold a sustained melody note while the accompaniment restrikes the same key, so lengths are compared only where no such unison overlaps.

# Choral pack sources

`tests/fixtures/choral/` holds the source MIDI for each bundled choral pack. The files are test references only and are never served by the site.

`frere-jacques.mid` is the Wikimedia Commons MIDI by User:Hyacinth (2021-02-15 revision), https://commons.wikimedia.org/wiki/File:Fr%C3%A8re_Jacques.mid. Its file page releases the encoding to the public domain (PD-old / PD-US); the tune is a traditional French round. It holds four equal entries of the same melody, staggered by two bars. `tests/piece-choral-packs.test.ts` compares `src/piece/packs/frere-jacques.piece.txt` with this file, part by part, within the whole span. SHA-256: `964715dce3df2489eb66e2c5a7106c8be525718dfc0b8392df3725eb25ce1d76`.

`dona-nobis-pacem.mid` is the Wikimedia Commons MIDI by Rabanus Flavus (2019-09-25), https://commons.wikimedia.org/wiki/File:Dona_nobis_pacem_(Kanon).mid. Rabanus Flavus dedicated the sound file to the public domain under CC0 1.0; the music is a traditional canon. It holds four sounding tracks and many repeats. Three tracks are the staggered entries (the same twelve-bar melody, four bars apart) and the fourth is a spare doubling an octave above the third entry. `src/piece/packs/dona-nobis-pacem.piece.txt` keeps the first complete cycle (bars 1–20) and drops the doubling; `tests/piece-choral-packs.test.ts` compares each kept part with its own track inside that trimmed span, by pitch and onset. SHA-256: `be5f0f60d988592b044af5b9b3cbf7df5011f0f7fe6a180f6d016082275822b8`.

`viva-la-musica.mid` is the Wikimedia Commons MIDI by User:Hyacinth (2015-08-25), https://commons.wikimedia.org/wiki/File:Viva,_Viva_la_Musica_Michel_Praetorius_three_voice_round.mid. The file page releases the encoding to the public domain (PD-old / PD-US); the three-voice round is by Michael Praetorius. It holds the three staggered entries already stacked, a second statement of the first two phrases, and a held final chord. `tests/piece-choral-packs.test.ts` compares `src/piece/packs/viva-la-musica.piece.txt` with this file part by part. SHA-256: `11f4bee11450c27ec68e40ef4bc9afc17a95ab0d617ffb85a2f83106d5eb52ed`.

`tallis-canon.mid` is the Open Hymnal Project's 2008 Revision MIDI, https://openhymnal.org/Midi/All_Praise_To_Thee_My_God_This_Night-Tallis_Canon.mid, after *A Hymnal* (Episcopal), 1916, Hymn 25. The music (Thomas Tallis, c. 1567) and the setting are public domain. Its tracks are soprano, alto, tenor and bass in that order; it contains every verse and an eight-note optional introduction. `src/piece/packs/tallis-canon.piece.txt` keeps verse 1 only (beats 8–39 of the source), and `tests/piece-choral-packs.test.ts` compares each part with its own track inside that trimmed span. SHA-256: `72fe937a73ea1d2569dcbdd6d49d67666c6982e4d7e3f70d3ba21701f291cf14`.

`praise-god-old-100th.mid` is the Open Hymnal Project's 2006 Revision MIDI, https://openhymnal.org/Midi/Praise_God_From_Whom_All_Blessings_Flow-Old_100th.mid, the Old 100th doxology attributed to Louis Bourgeois (c. 1551) with the setting from Sternhold and Hopkins' Psalter (1561). The words, music and setting are public domain. Its tracks are soprano, alto, tenor and bass in that order. It begins verse 1 at beat 0 with no separate introduction and carries 52 quarter-notes; `src/piece/packs/praise-god-old-100th.piece.txt` keeps that one verse in thirteen 4/4 bars, and `tests/piece-choral-packs.test.ts` compares each part with its own track. SHA-256: `972c266c091bc8174abcd21f6826730cf9e6f817e9c18abd91a211e63ee7cb6c`.

`amazing-grace.mid` is the Open Hymnal Project's 2006 Revision MIDI, https://openhymnal.org/Midi/Amazing_Grace-New_Britain.mid, the New Britain setting by James P. Carrell and David L. Clayton (1831) in Edwin Othello Excell's 1900 setting. The words, music and setting are public domain. Its tracks are soprano, alto, tenor and bass in that order. It opens with a four-bar soprano-only introduction; verse 1 begins when all four parts enter at beat 12 (a one-beat pickup in 3/4) and ends where the second verse begins, and it carries every later verse. `src/piece/packs/amazing-grace.piece.txt` keeps that one verse in seventeen bars, and `tests/piece-choral-packs.test.ts` compares each part with its own track inside the trimmed span. SHA-256: `78e0ec32c4e2111d544685f28def8ea01c42987004672551adc5df44b26b73c9`.

`holy-holy-holy.mid` is the Open Hymnal Project's 2005 Revision MIDI, https://openhymnal.org/Midi/Holy_Holy_Holy-Nicaea.mid, Nicaea by John Bacchus Dykes (1861) in the setting from *Hymns Ancient and Modern* (1869). The words, music and setting are public domain. Its tracks are soprano, alto, tenor and bass in that order. It opens with a two-bar soprano-only introduction; verse 1 begins when all four parts enter at beat 8 and ends where the second verse begins, and it carries every later verse. `src/piece/packs/holy-holy-holy.piece.txt` keeps that one verse in sixteen 4/4 bars, and `tests/piece-choral-packs.test.ts` compares each part with its own track inside the trimmed span. SHA-256: `ccd114c53c6cf679967123bba4e1ef8ddcb3232d11cd33bbc2e4f325b8ac85ea`.

`o-sacred-head.mid` is the Open Hymnal Project's 2007 Revision MIDI, https://openhymnal.org/Midi/O_Sacred_Head_Now_Wounded-Passion_Chorale-Herzlich_Tut_Mich_Verlangen.mid, the Passion Chorale by Hans Leo Hassler (1601), adapted and set by J. S. Bach (1729), after the Episcopal Hymnal, 1916, Hymn 158. The words, music and setting are public domain. Its tracks are soprano, alto, tenor and bass in that order. It opens with a two-bar soprano-only introduction; verse 1 begins when all four parts enter at beat 8 (a one-beat pickup in 4/4) and ends where the second verse begins, and it carries many later stanzas. `src/piece/packs/o-sacred-head.piece.txt` keeps that one stanza in seventeen bars, and `tests/piece-choral-packs.test.ts` compares each part with its own track inside the trimmed span. SHA-256: `ad5e2b865b089a244794a7e441ae554bb1f36b643f3b4f3111677bcc6fe9a81a`.

`be-thou-my-vision.mid` is the Open Hymnal Project's 2008 Revision MIDI, https://openhymnal.org/Midi/Be_Thou_My_Vision-Slane.mid, the traditional Irish tune Slane in Mark Hamilton Dewey's 2007 SATB setting, which he released to the public domain on 27 July 2007. Its tracks are soprano, alto, tenor and bass in that order. It opens with a four-bar soprano-only introduction; verse 1 begins when all four parts enter at beat 12 and ends where the second verse begins, and it carries every later verse. `src/piece/packs/be-thou-my-vision.piece.txt` keeps that one verse in sixteen 3/4 bars, and `tests/piece-choral-packs.test.ts` compares each part with its own track inside the trimmed span. SHA-256: `e30193925d0a8c72f54c307c2bd0dffc6c6414c574fd8040ccd8ec8adbb057fa`.
