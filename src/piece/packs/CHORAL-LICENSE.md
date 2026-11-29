# Choral packs: sources, licences and attribution

Every choral piece in `src/piece/packs/` carries its own `source:`, `licence:` and `redistributable: yes` headers. This file records where each pack came from, under what terms it may be shared, and who should be credited. A pack is added here in the same change that adds the `.piece.txt` file.

Choral packs are transcribed from the source MIDI named below; ABC or LilyPond files are used only to confirm spelling and bar lines. Each source MIDI used is copied to `tests/fixtures/choral/` and listed in `tests/fixtures/NOTICE.md`, and `tests/piece-choral-packs.test.ts` compares every part with that MIDI. Lyrics are never carried: a choral pack contains no `W:`/`w:` line and no lyric text.

## Bundled

### Frère Jacques

- **Pack:** `frere-jacques.piece.txt`
- **Composer:** Traditional French round
- **Source:** Wikimedia Commons, MIDI by User:Hyacinth, 2021-02-15 revision — https://commons.wikimedia.org/wiki/File:Fr%C3%A8re_Jacques.mid
- **Source file:** https://upload.wikimedia.org/wikipedia/commons/d/dd/Fr%C3%A8re_Jacques.mid
- **Licence:** Public domain (PD-old / PD-US). The tune is traditional; the file page releases the MIDI encoding to the public domain.
- **Credit:** User:Hyacinth and Wikimedia Commons.
- **Arrangement:** Four equal entries of the same eight-bar melody, staggered by two bars and already stacked in the source MIDI. The source's final bar is 5/4, where the last entry holds its closing note; it is kept as written.
- **Test fixture:** `tests/fixtures/choral/frere-jacques.mid`

### Dona nobis pacem

- **Pack:** `dona-nobis-pacem.piece.txt`
- **Composer:** Traditional canon
- **Source:** Wikimedia Commons, MIDI by Rabanus Flavus (2019-09-25) — https://commons.wikimedia.org/wiki/File:Dona_nobis_pacem_(Kanon).mid
- **Source file:** https://upload.wikimedia.org/wikipedia/commons/a/af/Dona_nobis_pacem_%28Kanon%29.mid
- **Licence:** CC0 1.0 Universal. The music is traditional, and the sound file was dedicated to the public domain by Rabanus Flavus.
- **Credit:** Rabanus Flavus and Wikimedia Commons.
- **Arrangement:** Three staggered entries of the same twelve-bar melody, four bars apart. The source's fourth sounding track is a spare doubling an octave above the third entry and is dropped. One complete cycle is kept (bars 1–20). The source has no time signature; its note lengths fill a 6/4 bar exactly (six quarter-beats, felt three plus three), so the pack is notated in 6/4 at the source's q=110.
- **Test fixture:** `tests/fixtures/choral/dona-nobis-pacem.mid`

### Viva, viva la musica

- **Pack:** `viva-la-musica.piece.txt`
- **Composer:** Michael Praetorius (1571–1621)
- **Source:** Wikimedia Commons, MIDI by User:Hyacinth (2015-08-25) — https://commons.wikimedia.org/wiki/File:Viva,_Viva_la_Musica_Michel_Praetorius_three_voice_round.mid
- **Source file:** https://upload.wikimedia.org/wikipedia/commons/c/ca/Viva%2C_Viva_la_Musica_Michel_Praetorius_three_voice_round.mid
- **Licence:** Public domain (PD-old / PD-US). The composition and the file page's encoding are public domain.
- **Credit:** User:Hyacinth and Wikimedia Commons.
- **Arrangement:** Three equal entries of the same six-bar melody, two bars apart and already stacked. The source repeats the first and second phrases once and closes on a held G-major chord (G4–B4–D5); that final bar is kept, so the round is heard once over eleven bars.
- **Test fixture:** `tests/fixtures/choral/viva-la-musica.mid`

### All Praise to Thee, My God, This Night (Tallis' Canon)

- **Pack:** `tallis-canon.piece.txt`
- **Composer:** Thomas Tallis (c. 1567); setting after *A Hymnal* (Episcopal), 1916, Hymn 25
- **Source:** Open Hymnal Project, 2008 Revision — https://openhymnal.org/Midi/All_Praise_To_Thee_My_God_This_Night-Tallis_Canon.mid
- **Source file:** https://openhymnal.org/Midi/All_Praise_To_Thee_My_God_This_Night-Tallis_Canon.mid
- **Licence:** Public domain (words, music and setting). The Open Hymnal ABC states `copyright: public domain`.
- **Credit:** Open Hymnal Project; the setting follows the Episcopal Hymnal, 1916, Hymn 25.
- **Arrangement:** The standard SATB hymn setting, not the staggered canon: four simultaneous parts (soprano, alto, tenor, bass) from the source MIDI's tracks 1–4 in that order. Verse 1 only (the source's second 32-note block, beats 8–39; the eight-note optional introduction at beats 0–7 and all later verses are dropped). Nine bars with a one-beat pickup and a three-beat close.
- **Test fixture:** `tests/fixtures/choral/tallis-canon.mid`

### Praise God From Whom All Blessings Flow (Old 100th)

- **Pack:** `praise-god-old-100th.piece.txt`
- **Composer:** Words: Thomas Ken, 1674. Music: Old 100th, Genevan Psalter, attr. Louis Bourgeois, c. 1551. Setting: Sternhold and Hopkins' Psalter, 1561
- **Source:** Open Hymnal Project, 2006 Revision, after Sternhold and Hopkins' Psalter (1561) — https://openhymnal.org/Midi/Praise_God_From_Whom_All_Blessings_Flow-Old_100th.mid
- **Source file:** https://openhymnal.org/Midi/Praise_God_From_Whom_All_Blessings_Flow-Old_100th.mid
- **Licence:** Public domain (words, music and setting). The Open Hymnal ABC states `copyright: public domain`.
- **Credit:** Open Hymnal Project; music attributed to Louis Bourgeois and the Genevan Psalter, with the setting from Sternhold and Hopkins' Psalter, 1561.
- **Arrangement:** The standard SATB doxology: four simultaneous parts (soprano, alto, tenor, bass) from the source MIDI's tracks 1–4 in that order. One verse only, all 52 quarter-notes of it, in thirteen 4/4 bars. This MIDI has no separate introduction before verse 1; the verse begins at beat 0 and every later repeat is dropped. Notes held across a bar line are tied.
- **Test fixture:** `tests/fixtures/choral/praise-god-old-100th.mid`

### Amazing Grace

- **Pack:** `amazing-grace.piece.txt`
- **Composer:** Words: John Newton, 1779 (last verse author unknown, before 1829). Music: New Britain, James P. Carrell and David L. Clayton, 1831. Setting: Edwin Othello Excell, 1900
- **Source:** Open Hymnal Project, 2006 Revision, after *Joy to the World* (1915), Hymn 209, ed. E. O. Excell — https://openhymnal.org/Midi/Amazing_Grace-New_Britain.mid
- **Source file:** https://openhymnal.org/Midi/Amazing_Grace-New_Britain.mid
- **Licence:** Public domain (words, music and setting). The Open Hymnal ABC states `copyright: public domain`.
- **Credit:** Open Hymnal Project; setting by Edwin Othello Excell, after James P. Carrell and David L. Clayton's New Britain.
- **Arrangement:** The standard SATB hymn: four simultaneous parts (soprano, alto, tenor, bass) from the source MIDI's tracks 1–4 in that order. Verse 1 only: the source opens with a four-bar soprano-only introduction, and the verse begins when all four parts enter at beat 12 (a one-beat pickup in 3/4) and ends where the second verse begins. All later verses are dropped. Seventeen bars: a one-beat pickup, fifteen full 3/4 bars and a two-beat close; notes held across a bar line are tied.
- **Test fixture:** `tests/fixtures/choral/amazing-grace.mid`

### Holy, Holy, Holy

- **Pack:** `holy-holy-holy.piece.txt`
- **Composer:** Words: Reginald Heber, 1826. Music: Nicaea, John Bacchus Dykes, 1861. Setting: Hymns Ancient and Modern, 1869
- **Source:** Open Hymnal Project, 2005 Revision, after *Hymns Ancient and Modern*, 1869, hymn 135 — https://openhymnal.org/Midi/Holy_Holy_Holy-Nicaea.mid
- **Source file:** https://openhymnal.org/Midi/Holy_Holy_Holy-Nicaea.mid
- **Licence:** Public domain (words, music and setting). The Open Hymnal ABC states `copyright: public domain`.
- **Credit:** Open Hymnal Project; music by John Bacchus Dykes, setting from *Hymns Ancient and Modern*.
- **Arrangement:** The standard SATB hymn: four simultaneous parts (soprano, alto, tenor, bass) from the source MIDI's tracks 1–4 in that order. Verse 1 only: the source opens with a two-bar soprano-only introduction, and the verse begins when all four parts enter at beat 8 and ends where the second verse begins. All later verses are dropped. Sixteen 4/4 bars; the raised fourth is spelled G-sharp and the lowered seventh C-natural, as the source ABC writes them.
- **Test fixture:** `tests/fixtures/choral/holy-holy-holy.mid`

### O Sacred Head, Now Wounded

- **Pack:** `o-sacred-head.piece.txt`
- **Composer:** Words: attr. Bernard of Clairvaux, tr. James W. Alexander, 1830. Music: Hans Leo Hassler, 1601, adapted and set by J. S. Bach, 1729 (Passion Chorale / Herzlich tut mich verlangen)
- **Source:** Open Hymnal Project, 2007 Revision, after the Episcopal Hymnal, 1916, Hymn 158 — https://openhymnal.org/Midi/O_Sacred_Head_Now_Wounded-Passion_Chorale-Herzlich_Tut_Mich_Verlangen.mid
- **Source file:** https://openhymnal.org/Midi/O_Sacred_Head_Now_Wounded-Passion_Chorale-Herzlich_Tut_Mich_Verlangen.mid
- **Licence:** Public domain (words, music and Bach setting). The Open Hymnal ABC states `copyright: public domain`.
- **Credit:** Open Hymnal Project; music by Hans Leo Hassler, adapted and set by J. S. Bach, after the Episcopal Hymnal, 1916, Hymn 158.
- **Arrangement:** The standard SATB chorale: four simultaneous parts (soprano, alto, tenor, bass) from the source MIDI's tracks 1–4 in that order. Verse 1 only: the source opens with a two-bar soprano-only introduction, and the verse begins when all four parts enter at beat 8 (a one-beat pickup in 4/4) and ends where the second verse begins. All later verses are dropped. Seventeen bars: a one-beat pickup, fifteen full 4/4 bars and a three-beat close. The sounding key is A minor with no key signature, so the leading tone G-sharp, the raised third C-sharp, the raised sixth F-sharp and the lowered second B-flat are spelled explicitly, as the source ABC writes them.
- **Test fixture:** `tests/fixtures/choral/o-sacred-head.mid`

### Be Thou My Vision

- **Pack:** `be-thou-my-vision.piece.txt`
- **Composer:** Words: attr. Dallan Forgaill, 8th century; tr. Mary Byrne, 1905, and Eleanor Hull, 1912. Music: Slane, traditional Irish. Setting: Mark Hamilton Dewey, 2007, released to the public domain
- **Source:** Open Hymnal Project, 2008 Revision — https://openhymnal.org/Midi/Be_Thou_My_Vision-Slane.mid
- **Source file:** https://openhymnal.org/Midi/Be_Thou_My_Vision-Slane.mid
- **Licence:** Public domain. The setting's new portions were dedicated to the public domain by Mark Hamilton Dewey on 27 July 2007; the Open Hymnal ABC states `copyright: public domain`.
- **Credit:** Mark Hamilton Dewey, who set the tune and released that setting to the public domain; Open Hymnal Project; the traditional Irish tune Slane.
- **Arrangement:** The standard SATB setting: four simultaneous parts (soprano, alto, tenor, bass) from the source MIDI's tracks 1–4 in that order. Verse 1 only: the source opens with a four-bar soprano-only introduction, and the verse begins when all four parts enter at beat 12 and ends where the second verse begins. All later verses are dropped. Sixteen 3/4 bars. The key is E-flat major, so the lowered fourth is spelled A-flat (not G-sharp), as the source ABC writes it.
- **Test fixture:** `tests/fixtures/choral/be-thou-my-vision.mid`

### Aus meines Herzens Grunde (Chorale 1), BWV 269

- **Pack:** `bwv-269.piece.txt`
- **Composer:** Johann Sebastian Bach (1685–1750)
- **Source:** Mutopia Project piece 378, LilyPond typeset by Laurent Ducos (Mutopia-2013/03/22-378) — https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=378
- **Source file:** https://www.mutopiaproject.org/ftp/BachJS/BWV269/bwv_269/bwv_269.mid (LilyPond: https://www.mutopiaproject.org/ftp/BachJS/BWV269/bwv_269/bwv_269.ly)
- **Licence:** Public domain. Mutopia: "Placed in the public domain by the typesetter"; the edition is dedicated to the public domain.
- **Credit:** Laurent Ducos, who typeset the edition, and the Mutopia Project.
- **Arrangement:** Four simultaneous parts (soprano, alto, tenor, bass), transcribed from the LilyPond edition's separate Soprane, Alto, Tenor and Basse voices and its italiano note names. The first section is a `\repeat volta 2` (a one-beat pickup, six 3/4 bars and a 2/4 cadence) and is kept as `|:`/`:|`; the second section opens with a 1/4 pickup and runs fourteen 3/4 bars to a two-beat close. The source MIDI has only two note tracks, merging soprano with alto on the treble staff and tenor with bass on the bass staff, and plays the repeat only once. `tests/piece-choral-packs.test.ts` compares the union of each staff's two parts with its track by pitch and onset, over the MIDI's actual span.
- **Test fixture:** `tests/fixtures/choral/bwv-269.mid`

## Not bundled

Not bundled, and not to be bundled: the music21 corpus Bach chorales, craigsapp/KernScores encodings (CC BY-NC-SA), CPDL License editions, and Open Hymnal settings credited to the 1931 Evangelical Lutheran Hymn-Book.

## Template for a new choral pack

Copy this block into the `## Bundled` section when a pack is added, and fill every line from the source file's own page:

```markdown
### <Title>

- **Pack:** `<name>.piece.txt`
- **Composer:** <composer and dates, as the source states them>
- **Source:** <repository or publisher>, <typesetter or encoder and revision>, <URL>
- **Source file:** <direct file URL>
- **Licence:** <licence id and the exact public-domain or CC statement on the source page>
- **Credit:** <every person or project the licence asks to be credited>
- **Arrangement:** <number of parts, which verse or how many canon cycles, and any trimming>
- **Test fixture:** `tests/fixtures/choral/<name>.mid`
```

The pack's headers use the same words as this entry: `title:`, `composer:`, `source:`, `licence:`, `redistributable: yes`, `verified: sources`, `pitch-mode: sounding`, `kind: choral`. Its `voices:` header names one monophonic part per voice, and every part stays monophonic: no chord and no overlapping notes inside a voice.
