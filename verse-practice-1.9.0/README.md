# Verse Practice

An offline app for spending eight active hours learning Shakespeare’s sonnets, followed by a blind recall test. Version 1.9.0.

## Share a role in The Proposal

Extract the ZIP and open **chubukov.html** for Chubukov’s 54 speeches or **lomov.html** for Lomov’s 75. Both work offline. Each role has six sections and a complete run. Chubukov opens the play. Subsequent speeches use the preceding speaker’s dialogue as the cue. **Start rehearsal** introduces speeches with spaced review. **Run cues in order** tests the selected part in script order. Each role and section saves its own progress in the browser. For GitHub Pages, share the corresponding HTML page under the published folder.

The rehearsal follows the supplied acting script, including its highlighted dialogue. It is based on the Julius West translation in *Plays by Anton Chekhov, Second Series*. The six rehearsal divisions are editorial. Stage directions are excluded from typed recall. [Source edition](https://www.gutenberg.org/ebooks/7986)

## Start

Open `index.html` in a desktop browser. Everything the app needs is in this folder. Use the same browser profile and location throughout the experiment. Alternatively, serve the files from a static web server. On HTTPS or localhost, the app also supports installation and offline caching after the first load.

The thirty numbers in `longlist.txt` form the fixed study and test pool. **Start study** starts the clock and records the shuffled introduction order.

Visitors can play directly on the published Pages site or use **Code → Download ZIP** on GitHub, extract the files and open `index.html`. Each browser keeps its own session.

## Continue with your studied sonnets

From the original experiment, open **Practise studied sonnets**. The app lists the sonnets introduced in your saved session. If it finds seven, choose **Practise these 7 sonnets**. If more were introduced, select your seven. The selection is fixed for continued practice. The route `index.html#studied` reopens it directly.

Continued practice copies the selected cards, their review dates, and any quatrain-gap assignments. Lines, passages, whole-poem recall and repairs use the usual study controls. The practice clock counts upwards across visits. Continued practice has its own saved progress, log and private backup. To recover it in a fresh browser, open **Practise studied sonnets → Restore a continued-practice backup**.

## Learn a part in a play

Open **Poetry library → Add a play scene**. Paste the dialogue, pick your role and save. Open the scene from the shelf and choose **Start rehearsal**. Use a speaker name followed by a colon for each speech. Continuation lines belong to the same speech. Square brackets enclose stage directions.

    ALEX: Did you bring the key?
    SAM: I left it by the gate.
    ALEX: [Looks outside.] Then we should go.

Read your speech with the preceding speaker’s cue, press **Enter** to hide your words, then type your reply. The opening speaker gets a start-of-scene cue. The app introduces speeches in script order and brings them back for spaced recall. After a miss, Enter retries the speech. **T** marks a practice answer correct and **Undo** restores the previous step. At the end of the study timer, rehearse all your cues in order. **Export scene** saves the script and selected role for importing on another device. Public logs use numeric speech IDs.

## Other poetry

Open **Poetry library → Create a collection**, choose a study duration (1–480 minutes), and paste each poem under its title. A blank line starts a new stanza. **Save collection** adds it to this browser’s shelf. Select its name to start studying. The app uses the title as the blind-test prompt and the preceding line as the continuation cue, including across stanza boundaries. Collections support 1–100 poems. For longer works, use excerpts of up to 5,000 characters and 700 words per entry.

**Export poems** creates a reusable JSON file containing the collection name, duration, titles and verse. Other visitors can import it from their library. Each import starts a separate collection with its own progress. Public activity exports use numeric poem IDs and omit titles and custom text. A private backup includes the collection and its session. To restore on a different device, import the matching collection first, then restore the private backup from that collection’s start screen.

To offer a collection to everyone on GitHub Pages, add its exported JSON object to the array in `catalog.js`, giving it a unique permanent `id` such as `winter-poems-v1`. Use a new ID if you change the poems or study duration. Visitors see it in the library and can open the collection directly with `index.html#collection-winter-poems-v1`. When updating published assets, also change the cache version in `sw.js` so returning visitors receive the new files. The fixed Shakespeare experiment is always available from the library.

## Study and examination

- Read the marked line in its quatrain or couplet. For a continuation, the preceding line is labelled in both study and recall, including across stanza breaks. The number prompts the opening line.
- **Enter** hides the text, checks a typed attempt, or advances from feedback. **Shift+Enter** adds a line break in practice. A first miss repeats the line. A second miss automatically produces a phrase gap. Filling it returns to the full line. **Practise later** defers a difficult prompt.
- A first reading and an immediate retry give no evidence of delayed recall. Before adding a fifth unconfirmed line, the queue revisits earlier lines. It checks the remaining lines before the first whole-poem attempt. A whole-poem score below 70% triggers repair of the affected lines and a second whole-poem check before a new poem. Practise later remains available. These are practice decisions only. Exam scores remain continuous. Upgrading a running session records the scheduler change and its active-study time in the public JSON log.
- Due reviews compete with new lines. The queue allows more consecutive reviews as the backlog grows, then introduces another line. First independent attempts schedule reviews one to four minutes ahead. Later delays scale with accuracy up to two hours. Corrections and assisted answers give no interval extension. Once a whole poem enters review, its whole-poem prompt replaces routine individual-line reviews. A miss brings the first affected line back for repair. Near the end, the app estimates the time to learn another poem from observed line-learning time and uses remaining time for consolidation.
- On practice feedback, press **T** to mark the entire answer correct, or press **T** again to undo. **Enter** continues. The activity log retains the original score and records the override.
- **Undo** (or **Alt+Z**) reverses the last submission or prompt transition in the open tab. It restores the previous draft and review schedule. Active time continues to count and the log records the undo. Reloading clears this one-step history.
- **Esc** pauses or resumes. Hiding the tab pauses the clock. A suspended browser that misses more than a minute of heartbeats returns paused. Reviews age in real time during breaks. A browser restart recovers the most recent checkpoint paused. Keep a private backup, particularly before clearing browser data or moving the app.
- At eight active hours the study screen closes. The test shuffles all thirty numbers independently. Enter adds a line. **Command+Enter** or **Ctrl+Enter** submits the answer or skips an empty response. Results appear after the final submission.
- The scorer aligns word sequences and counts insertions, omissions and substitutions. It ignores case, punctuation and line breaks. Hyphenated compounds accept spaced or joined spellings (death-bed, death bed, deathbed). Unaccented past-tense and participle spellings such as turn’d/turned and bless’d/blessed/blest match. Pronunciation-changing elisions (o’er/over, ne’er/never) and an explicitly syllabic ending (blessèd/bless’d) remain distinct. Earlier recorded scores retain their original rules; the public log records when the scorer changes. Accuracy is max(0, 1 − errors / reference words). A skip scores zero. On the results screen you can mark an attempted poem correct with one button. The report retains raw and adjusted scores, total equivalent sonnets recalled, word-weighted accuracy and the perfect count.
- Daily whole-poem reviews start 24 hours after the exam for poems introduced or attempted. Check due reviews from the results screen. The bundled FSRS scheduler schedules subsequent reviews. Its inferred ratings are Again below 75% word accuracy, Hard below 90%, Good for higher partial recall and Easy for exact recall. These are scheduling heuristics. They do not change experiment scores.

## Passage recall

As you learn the lines, the app asks for short passages from the preceding line. In a sonnet, single-line learners practise lines 4–5 together, then four-line passages at 3–6, 7–10 and 11–14. With overlapping pairs enabled, the existing two-line questions already cover 4–5. A passage enters practice once its lines have been recalled or confirmed on review. A correct unaided passage also counts as recall of its component lines. After a successful retry, those lines get a short delay before their next independent check. The passage can return for spaced practice until the first whole-poem test. Scores, typos and drafts are recorded separately for each passage.

## Overlapping pairs

At setup or on a break, open **Recall prompts** and choose **Use overlapping pairs for new poems**. A fourteen-line sonnet then has thirteen recall prompts: 1–2, 2–3, …, 13–14. The first prompt gives the number or title. Each later prompt supplies the preceding line, including across stanzas. Both target lines appear during learning and are scored together for written recall. Phrase repairs retain the neighbouring line. Already introduced poems keep their format.

## Quatrain gaps with an earlier baseline

After studying four sonnets, pause and open **Try quatrain gaps → Enable quatrain gaps**. The comparison uses the first four introduced sonnets in your existing study order. The next two unseen sonnets get the exercise (one if only one remains). The app keeps the introduction order and your current passage.

Read each quatrain and press **Enter** to hide one word per line. Use **Tab** between gaps and **Enter** to check. Blank or incorrect answers repeat at the same length. Once every gap is correct, the same gaps grow by one adjacent word per round until only one cue word remains on each line. The closing couplet follows the same sequence. Ordinary line or pair recall follows the last round. A miss on that recall, including a later spaced review, reopens the stanza one rung below full recall. Each missed line shows one cue word. Once you fill the gaps, the same recall prompt returns. A line recalled correctly in a pair stays visible during repair. The activity log records each assisted round separately. An unfinished quatrain from the previous version continues from its existing gaps.

The pause and results screens compare active minutes to first whole-poem submission, accuracy on that submission, and eventual blind-test accuracy. The public JSON includes those figures and the prompt span for each poem. The earlier poems were learned at a different point in the session, so fatigue, familiarity with the app and time to the final test may also affect the comparison.

## Continuing an earlier listening session

Version 1.4.1 resumes the same sonnet and line with typed practice. A partially typed recall answer is retained. If the wording had been revealed or dictated, the app asks for a fresh typed retry. The public log keeps earlier listening activity and records the active-study time when the trial ended.

## Files to publish

Upload the contents of the source release ZIP to a repository. It contains the complete app, frozen reference texts, default longlist, third-party notice and this guide. For GitHub Pages, select deployment from a branch and serve the repository root. Relative paths work under a project subdirectory. No build step, account configuration or environment variables are required.

**Public log** downloads JSON with the release, selected list, shuffle seeds and orders, activity, and completed test scores. **Activity CSV** is a flat table of the same events. Time is expressed relative to the start, with a separate active-study counter. Events record question type, sonnet, line (zero for whole-poem prompts), scheduling delay and error counts. Public exports omit typed text, absolute timestamps, local paths, accounts and device identifiers. They describe learning performance and break lengths. The app sends no study data to a server.

**Private backup** is for recovery. It includes drafts, examination answers and absolute scheduler timestamps. Store it separately from publication files. Restore from the start or pause screen. The rehearsal uses separate storage.

## Sources

The reference text is transcribed from the public-domain Shakespeare’s Sonnets, ebook 1041, from the [Project Gutenberg transcription](https://github.com/GITenberg/Shakespeare-s-Sonnets_1041/blob/master/1041.txt). The release includes the thirty approved sonnets.

Daily scheduling uses [ts-fsrs 5.2.0](https://github.com/open-spaced-repetition/ts-fsrs), distributed under the MIT licence in `vendor/LICENSE`. Its browser bundle is included for offline operation. Intraday practice uses the documented line and whole-poem scheduler in `engine.js`.
