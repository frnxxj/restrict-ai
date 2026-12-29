# Filter rules

This page covers the card rules added in 0.9.0. Test names refer to [web.test.js](../tests/web.test.js). The selectors are in [web-adapters.js](../extension/platforms/web-adapters.js).

## Common behavior

- The rules need **Filter all HTTPS sites**. Hostnames match exactly. Discourse is the exception: it is detected by `<meta name="generator">` on any other host.
- A headline or category match shows a notice, unless **Show notices for weaker signals** is off. With **Collapse posts about AI** on, it collapses the card.
- A headline matches `AI` or `ИИ` in capitals, or a listed AI product or phrase. A category matches a tag such as `ai`, `genai`, `artificial intelligence`, or `ии`.
- A tag never collapses a post by itself, because it names a subject. A generator tag such as `aiart` or `midjourney` shows a notice.
- The general label, metadata, and assistant rules also apply inside these cards.
- Headlines and tags in quotes, code, forms, editable fields, navigation, dialogs, and chat messages are skipped. A card that contains an input or editor is not marked.
- **Undo:** **Show** reveals a collapsed card and **Dismiss** closes a notice. Turning off the main switch or the site switch restores the page.

## Labels, threads, and chats

| Case                                       | Action                                                                                                                            | Test                                                               |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| A labeled comment with replies             | Fold the text of that comment when it has its own container, such as `[slot=comment]` or `.comment-body`. Otherwise show a notice | `Forum: a labeled reply folds its own text and keeps the branch`   |
| A labeled post that contains its comments  | Show a notice and hide nothing                                                                                                    | `A labeled post with comments gets a notice and stays open`        |
| A badge on one of several similar cards    | Fold that card only                                                                                                               | `A badge folds its own card, not the page article around the grid` |
| An assistant reply that is still streaming | Stays open after **Show**. The next reply folds                                                                                   | `Chat: Show survives streaming, the next reply still folds`        |

The other tests are in [robustness.test.js](../tests/robustness.test.js).

## Rules

| Domain                                | Signal                                                  | Smallest container                     | Exclusions                                        | Action                                                           | Undo                    | Check cost                                                     | Test                                                                                                                                                       |
| ------------------------------------- | ------------------------------------------------------- | -------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `techcrunch.com`                      | `.loop-card__title` headline, `.loop-card__cat` section | `.loop-card`                           | Other card text is not read for topics            | Notice, or collapse with the topic switch                        | **Dismiss** or **Show** | Selectors and text patterns on changed cards                   | `Adapter https://techcrunch.com/: only the matching card gets a notice, then folds`; `Adapter: a site category is a topic with its own reason`             |
| `dev.to`                              | `.crayons-story__title` headline, story tags            | `.crayons-story`                       | Comment previews are not read for topics          | Notice, or collapse with the topic switch                        | **Dismiss** or **Show** | Selectors and text patterns on changed cards                   | `Adapter https://dev.to/t/ai: only the matching card gets a notice, then folds`; `Adapter: AI in a comment, excerpt or author link does not mark the card` |
| `lobste.rs`                           | `h2` headline, `a.tag`                                  | `li.story`                             | Other story text is not read for topics           | Notice, or collapse with the topic switch                        | **Dismiss** or **Show** | Selectors and text patterns on changed cards                   | `Adapter https://lobste.rs/: only the matching card gets a notice, then folds`                                                                             |
| `stackoverflow.com`                   | Summary title, `a.post-tag`                             | `.s-post-summary`                      | Excerpts are not read for topics                  | Notice, or collapse with the topic switch                        | **Dismiss** or **Show** | Selectors and text patterns on changed cards                   | `Adapter https://stackoverflow.com/questions: only the matching card gets a notice, then folds`                                                            |
| `news.ycombinator.com`                | `.titleline > a` headline                               | `.titleline`                           | Comments and the points line are not read         | Notice, or collapse the title line                               | **Dismiss** or **Show** | Selectors and text patterns on changed cards                   | `Adapter https://news.ycombinator.com/: only the matching card gets a notice, then folds`                                                                  |
| `mastodon.social`                     | Hashtag links and hashtag menu buttons                  | `article` (the innermost post)         | Post text is not read for tags                    | Generator tag: notice. AI tag: same as a topic                   | **Dismiss** or **Show** | Selectors and text patterns on changed posts                   | `Mastodon: a hashtag button marks one post, the text of others does not`                                                                                   |
| `www.magnific.com`, `www.freepik.com` | Hidden `.sr-only` label **Generated by AI**             | `figure[data-cy="resource-thumbnail"]` | Search filter buttons and tiles with other labels | Collapse the tile. Notice if **Collapse labeled content** is off | **Show** or **Dismiss** | One label selector and a text pattern on changed tiles         | `Gallery: only the labeled tile folds, the grid and filters stay` (runs on `www.magnific.com`)                                                             |
| Discourse forums                      | Topic title link                                        | `.topic-list-item .link-top-line`      | The rest of the table row stays visible           | Notice, or collapse the title line                               | **Dismiss** or **Show** | One `meta` query per full scan, then the same checks per title | `Adapter https://meta.discourse.org/latest: only the matching card gets a notice, then folds`                                                              |

After the first full scan, only changed cards are read again. A large batch of changes or new structured data causes a full scan. See `Incremental scan: equals a full scan and touches only changed cards`.

## Limits

Frames, open and closed shadow roots, and HTTP pages are not filtered. Site markup can change. Pixels and writing style are not analyzed.

## Next steps

These are not implemented. Each needs to meet its quality bar first.

| Step                          | Scope                                        | Quality bar                                                                                 |
| ----------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Pixel and text classification | Runs only on the device                      | Precision of at least 0.95 on a labeled holdout set before anything is hidden automatically |
| Chromium support              | A separate manifest with a `service_worker`  | The same tests pass                                                                         |
| New access (HTTP, frames)     | Requested as a separate, optional permission | The extension works unchanged when the permission is declined                               |
