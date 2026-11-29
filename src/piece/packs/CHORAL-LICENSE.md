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

## Planned starter set

These entries are reserved here so that each later pack has its attribution ready. A row is a licence and source record, not a claim that the pack is already bundled.

| Piece | Source | Licence and credit |
| --- | --- | --- |
| Amazing Grace (New Britain) | Open Hymnal Project, 2006 Revision; setting by Edwin Othello Excell, 1900 — https://openhymnal.org/Midi/Amazing_Grace-New_Britain.mid | Public domain; Open Hymnal Project |
| Holy, Holy, Holy (Nicaea) | Open Hymnal Project, 2005 Revision; John Bacchus Dykes, 1861 — https://openhymnal.org/Midi/Holy_Holy_Holy-Nicaea.mid | Public domain; Open Hymnal Project |
| O Sacred Head, Now Wounded (Passion Chorale) | Open Hymnal Project, 2007 Revision, after the Episcopal Hymnal, 1916, Hymn 158 — https://openhymnal.org/Midi/O_Sacred_Head_Now_Wounded-Passion_Chorale-Herzlich_Tut_Mich_Verlangen.mid | Public domain; Open Hymnal Project |
| Aus meines Herzens Grunde (Chorale 1), BWV 269 | Mutopia Project piece 378, typeset by Laurent Ducos (Mutopia-2013/03/22-378) — https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=378 | Public domain; credit Laurent Ducos and the Mutopia Project |
| Be Thou My Vision (Slane) | Open Hymnal Project, 2008 Revision; setting by Mark Hamilton Dewey, 2007 — https://openhymnal.org/Midi/Be_Thou_My_Vision-Slane.mid | Public domain, including Dewey's 2007 dedication; credit Mark Hamilton Dewey and Open Hymnal Project |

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
