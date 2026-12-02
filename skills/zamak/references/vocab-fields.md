# Vocab Fields

Pick & Fill and Fill Bookmarks both return these three fields for each word.

## translation

The English meaning in this caption, not a dictionary dump. Keep it concise. When the word is an inflected verb or adjective, end with its dictionary form in parentheses, such as `as if wandering lost (헤매다)` for 헤매듯, so the learner can look it up. A noun with a particle needs none, because the noun already shows in the row.

Translate only the picked text, and leave out the words around it, which the row already shows. For 받아주겠다 in 못 받아주겠다, that is `will play along (받아주다)`, without the "can't" of 못. When the pick is one part of a set phrase, give that part's own meaning and leave the phrase to `notes`. For 부린다고 in 억지를 부린다고, that is `showing (a behavior) (부리다)`, with 억지(를) 부리다 (be unreasonable) in the note, because "being unreasonable" would put 억지's meaning on 부리다.

## etymology

The word's origin or structure when it helps learning, otherwise an empty string. Use a minimal format with no explanations beyond a short gloss:

- Sino-Korean: Hanja, followed by Japanese kanji when they differ (`價格 / 価格`, `希望`)
- auxiliary verb compounds: `잊다 + 버리다`
- passive, causative, and nominalization: `듣다 + 리 (passive)`, `웃다 + 기 (causative)`, `걷다 + 음 (nominalization)`
- compounds, with each root before sound change and each native root's meaning in parentheses: `목 (throat) + 숨 (breath)` for 목숨, `개 (dog) + 아지 (diminutive)` for 강아지, `갈비 (ribs) + 湯` for 갈비탕. Hanja get a gloss only in a Sino-Korean word that Japanese doesn't use, such as `訓 (teach) + 長 (head)` for 훈장 (village schoolteacher).
- loanwords, with the borrowing path: `computer`, `アルバイト / Arbeit`
- contractions: the full form, such as `아이` for 애

Leave it empty for native words with no analyzable structure (가다, 좋다) and origins that aren't established. Give every compound its split, even one that looks obvious, such as `숨 (breath) + 소리 (sound)` for 숨소리, because what is obvious depends on what the reader already knows. Don't guess a folk etymology. This field is about the word itself, so the grammar of its inflection goes in `notes`.

## notes

A note adds what the row and the etymology don't already show. The app shows each bookmark with its caption row, both the Korean and the English, so the row's own phrase recast as a usage, a split the etymology already gives, or a summary of the scene adds nothing. Most words have something that does:

- a contrast with a near-synonym or a similar form, especially one the video sets up, such as 번거롭다 (fiddly, with many steps) against 귀찮다 (can't be bothered) when 귀찮아 answers it in the next line
- a common use beyond this caption, such as 옆구리(를) 찌르다 (nudge someone to act) for 옆구리
- a Hanja homophone the reading hides, such as 豪氣 in 호기롭게 against 好奇 in 호기심, both read 호
- for an idiom built on a concrete image, that image in one clause, such as for 딴지 걸다: 딴지 (= 딴죽) is a leg-hook trip, so hooking one means raising petty objections
- when the pick is the less common form in its family, that it is, with the usual one, such as 굉장한 next to 굉장히, the form common in speech
- a Japanese parallel or gap, only when it actually helps understand the word, such as 생소하다, everyday in Korean while 生疎 is bookish
- related words, each tagged by what it is: `(.syn)` synonym, `(.ant)` antonym, `(.hon)` honorific form, `(.syn:native)` 순우리말 equivalent, `(.syn:casual)` or `(.syn:formal)` register variant. Separate multiple words with commas. Skip inflection pairs (닫히다 → 닫다) and contractions (뭐 → 무엇).

Leave the note empty only when none of these applies. A literal translation of a phrase still helps when it shows how a construction works, as in the 지킨다는 example below.

An inflected word is a stem (어간) plus endings (어미). When the pick carries an ending beyond the basics a learner at this level knows (-아/어요, -았/었-, -고, -는), or a construction made of several pieces, start the note with its breakdown: the stem, each ending or construction, and what it does. The note then goes on as above. A contracted construction can look like a different ending, so expand it to its full form. In an auxiliary construction, such as V-아/어 보다, 주다, 드리다, or 있다, the -아/어 attaches to the main verb and the later endings to the auxiliary. For example:

- 헤매듯: `헤매- + -듯 (as if)`
- 떠나던: `떠나- + -던 (recalls an action in progress in the past)`
- 조용할수록: `조용하- + -ㄹ수록 (the more ...)`
- 지킨다는 약속: `지킨- + -다는 (= -다고 하는) + 약속: a promise that says "I'll protect it"`
- 고백하래: `고백하- + -래 (= -라고 해: says to)`, not -ㄹ래 ("want to")
- 그래 봤자일 거 같다: `그렇- + -어 + 보- + -았자 (even if, it's no use) + 이- + -ㄹ 거 같다 (probably)`, not `보- + -아 봤자`

A noun with a particle gets a breakdown only when the noun is bound or the particle does something other than its default job. Name a bound noun (의존 명사), such as 외, 데, or 치, as bound, because it doesn't read as a word without its modifier, and say what an unusual particle does. A basic particle in its usual role, such as 이 in 죄책감이 or 씩 in 덩이씩, needs no breakdown. For example:

- 그 외의 것들: `외 (bound noun: other than) + 의`
- 트립닷컴에서 낳은 딸: `트립닷컴 + 에서 (marks an institution as the subject, as in 정부에서 발표했다)`, not a place

## Check a Fill

Notes and etymologies are free-form, so a fill can read fluently and still be wrong. Typical mistakes are a Hanja that belongs to a homophone, an origin that only sounds right, a word called the standard form of another, and an ending read the wrong way. The user reads each fill with its row, but a claim that sounds right can still get past them. So the user may ask a separate session, one that didn't write the fills, to check them.

The check covers only factual claims: Hanja and origins, standard-form and dialect statements, Japanese comparisons, and how a breakdown reads each ending. Check each claim against a dictionary such as 표준국어대사전, or another source you can cite, and report each fill that needs a fix with its evidence. The picks are the user's call, so the check leaves them alone.
