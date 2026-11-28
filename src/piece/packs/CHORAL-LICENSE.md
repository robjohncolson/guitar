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

## Planned starter set

These entries are reserved here so that each later pack has its attribution ready. A row is a licence and source record, not a claim that the pack is already bundled.

| Piece | Source | Licence and credit |
| --- | --- | --- |
| Dona nobis pacem | Wikimedia Commons, MIDI by Rabanus Flavus (2019) — https://commons.wikimedia.org/wiki/File:Dona_nobis_pacem_(Kanon).mid | CC0 1.0 Universal; dedicated to the public domain by Rabanus Flavus |
| Viva, viva la musica | Wikimedia Commons, MIDI by User:Hyacinth (2015) — https://commons.wikimedia.org/wiki/File:Viva,_Viva_la_Musica_Michel_Praetorius_three_voice_round.mid | Public domain (PD-old / PD-US); credit Hyacinth and Wikimedia Commons |
| All Praise to Thee, My God, This Night (Tallis' Canon) | Open Hymnal Project, 2008 Revision, after *A Hymnal* (Episcopal), 1916, Hymn 25 — https://openhymnal.org/Midi/All_Praise_To_Thee_My_God_This_Night-Tallis_Canon.mid | Public domain; Open Hymnal Project |
| Praise God From Whom All Blessings Flow (Old 100th) | Open Hymnal Project, 2006 Revision; Genevan Psalter, attr. Louis Bourgeois, c. 1551 — https://openhymnal.org/Midi/Praise_God_From_Whom_All_Blessings_Flow-Old_100th.mid | Public domain; Open Hymnal Project |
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
