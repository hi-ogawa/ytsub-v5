# Overview

Zamak turns YouTube videos into vocabulary study.

## Turn Watching Into Active Learning

YouTube has endless native content for a language learner. But watching alone is passive, so the words you meet slip away. To learn from a video, you need to pull out the words worth knowing, understand them, and come back to them later.

Existing tools mostly help one word at a time. Language Reactor and similar extensions show dual subtitles and translate a word when you click it. None of them pick out the useful vocabulary in a whole video and explain it in depth. An AI is good at exactly that, so Zamak builds its workflow around one.

## Study a Video

1. **Watch** a video with two caption tracks side by side with the language you're learning and a translation. When the auto caption quality is bad, let the AI correct it via a prompt.
2. **Bookmark** words and phrases by selecting them in a caption. Or skip this step and let the AI pick the interesting vocabulary for you.
3. **Fill vocabulary notes with an AI.** Zamak provides a prompt, which you can copy directly into any AI chat, such as Claude, ChatGPT, or Gemini, and then paste the generated answer back into the app. The AI adds a translation, the etymology, and usage notes to each bookmark.
4. **Study** your bookmarks through spaced repetition by adding them to a deck.

## Parts

Zamak has three parts. New videos start in the extension, the web app shows them on a phone, and the server holds the copy that both sync through.

| Part             | Used by                                                | Role                                                                                                                               |
| ---------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Chrome extension | You, in desktop Chrome on YouTube                      | The main client, and the only one that can fetch YouTube subtitles ([why](concepts/youtube-subtitle-fetching.md)). No login needed |
| Web app          | You, in any browser, including phones                  | A static client with the same pages as the extension, behind a login                                                               |
| Server           | The extension, the web app, and agents through its API | Handles login and synchronizes your data across devices                                                                            |

Zamak has no AI integration of its own. It provides prompts for any AI chat, and the [Zamak skill](../skills/zamak/SKILL.md) for agent harnesses.
