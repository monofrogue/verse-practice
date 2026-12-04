# Verse Practice

An offline app for spending eight active hours learning Shakespeare’s sonnets, followed by a blind recall test. Version 1.1.0.

## Start

Open `index.html` in a desktop browser. Everything the app needs is in this folder. Use the same browser profile and location throughout the experiment. Alternatively, serve the files from a static web server. On HTTPS or localhost, the app also supports installation and offline caching after the first load.

The thirty numbers in `longlist.txt` form the fixed study and test pool. **Start study** starts the clock and records the shuffled introduction order.

Visitors can play directly on the published Pages site or use **Code → Download ZIP** on GitHub, extract the files and open `index.html`. Each browser keeps its own session.

## Other poetry

Open **Poetry library → Create a collection**, choose a study duration (1–480 minutes), and paste each poem under its title. A blank line starts a new stanza. **Save collection** adds it to this browser’s shelf. Select its name to start studying. The app uses the title as the blind-test prompt and the preceding line as the continuation cue, including across stanza boundaries. Collections support 1–100 poems. For longer works, use excerpts of up to 5,000 characters and 700 words per entry.

**Export poems** creates a reusable JSON file containing the collection name, duration, titles and verse. Other visitors can import it from their library. Each import starts a separate collection with its own progress. Public activity exports use numeric poem IDs and omit titles and custom text. A private backup includes the collection and its session. To restore on a different device, import the matching collection first, then restore the private backup from that collection’s start screen.

To offer a collection to everyone on GitHub Pages, add its exported JSON object to the array in `catalog.js`, giving it a unique permanent `id` such as `winter-poems-v1`. Use a new ID if you change the poems or study duration. Visitors see it in the library and can open the collection directly with `index.html#collection-winter-poems-v1`. When updating published assets, also change the cache version in `sw.js` so returning visitors receive the new files. The fixed Shakespeare experiment is always available from the library.

## Study and examination

- Read the marked line in its quatrain or couplet. For a continuation, the preceding line is labelled in both study and recall, including across stanza breaks. The number prompts the opening line.
- **Enter** hides the text, checks a typed attempt, or advances from feedback. **Shift+Enter** adds a line break in practice. A first miss repeats the line. A second miss automatically produces a phrase gap. Filling it returns to the full line. **Practise later** defers a difficult prompt.
- Due reviews compete with new lines. The queue allows more consecutive reviews as the backlog grows, then introduces another line. First independent attempts schedule reviews one to four minutes ahead. Later delays scale with accuracy up to two hours. Corrections and assisted answers give no interval extension. Once a whole poem enters review, its whole-poem prompt replaces routine individual-line reviews. A miss brings the first affected line back for repair. Near the end, the app estimates the time to learn another poem from observed line-learning time and uses remaining time for consolidation.
- **Esc** pauses or resumes. Hiding the tab pauses the clock. A suspended browser that misses more than a minute of heartbeats returns paused. Reviews age in real time during breaks. A browser restart recovers the most recent checkpoint paused. Keep a private backup, particularly before clearing browser data or moving the app.
- At eight active hours the study screen closes. The test shuffles all thirty numbers independently. Enter adds a line. **Command+Enter** or **Ctrl+Enter** submits the answer or skips an empty response. Results appear after the final submission.
- The scorer aligns word sequences and counts insertions, omissions and substitutions. It ignores case, punctuation and line breaks. Accuracy is max(0, 1 − errors / reference words). A skip scores zero. You can forgive individual substituted words as typos on the results screen. The report retains raw and adjusted scores, total equivalent sonnets recalled, word-weighted accuracy and the perfect count.
- Daily whole-poem reviews start 24 hours after the exam for poems introduced or attempted. Check due reviews from the results screen. The bundled FSRS scheduler schedules subsequent reviews. Its inferred ratings are Again below 75% word accuracy, Hard below 90%, Good for higher partial recall and Easy for exact recall. These are scheduling heuristics. They do not change experiment scores.

## Files to publish

Upload the contents of the source release ZIP to a repository. It contains the complete app, frozen reference texts, default longlist, third-party notice and this guide. For GitHub Pages, select deployment from a branch and serve the repository root. Relative paths work under a project subdirectory. No build step, account configuration or environment variables are required.

**Public log** downloads JSON with the release, selected list, shuffle seeds and orders, activity, and completed test scores. **Activity CSV** is a flat table of the same events. Time is expressed relative to the start, with a separate active-study counter. Events record question type, sonnet, line (zero for whole-poem prompts), scheduling delay and error counts. Public exports omit typed text, absolute timestamps, local paths, accounts and device identifiers. They describe learning performance and break lengths. The app sends no study data to a server.

**Private backup** is for recovery. It includes drafts, examination answers and absolute scheduler timestamps. Store it separately from publication files. Restore from the start or pause screen. The rehearsal uses separate storage.

## Sources

The reference text is transcribed from the public-domain Shakespeare’s Sonnets, ebook 1041, from the [Project Gutenberg transcription](https://github.com/GITenberg/Shakespeare-s-Sonnets_1041/blob/master/1041.txt). The release includes the thirty approved sonnets.

Daily scheduling uses [ts-fsrs 5.2.0](https://github.com/open-spaced-repetition/ts-fsrs), distributed under the MIT licence in `vendor/LICENSE`. Its browser bundle is included for offline operation. Intraday practice uses the documented line and whole-poem scheduler in `engine.js`.
