# Restrict AI

**AntiAI 0.9.0** is a Firefox extension with a US English interface. It recognizes English and Russian labels. It filters AI features, collapses explicitly labeled content, and explains weaker signals without treating them as proof of authorship. See the [release notes](docs/releases/0.9.0.md).

![Animated covers in the thumbnail demo](docs/covers.png)

## Install for testing

1. Download the [project archive](https://github.com/frnxxj/restrict-ai/archive/refs/heads/main.zip) and extract it.
2. In Firefox 140 or later, open `about:debugging#/runtime/this-firefox`.
3. Select **Load Temporary Add-on**, then choose `extension/manifest.json`, or an `AntiAI-0.9.0.zip` package if you have one. The package is not signed by Mozilla.
4. Reload open pages. Firefox removes temporary extensions on restart.

If you already linked the extension folder, click **Reload** in the debugging page and refresh your tabs.

## Website filtering

Open AntiAI settings, enable **Filter all HTTPS sites**, approve the optional site access prompt, and reload open tabs. If you previously granted this permission for assistant buttons, the expanded filter uses that same permission.

| Signal                                                                 | Default behavior                                                      |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Explicit AI label, generation attribute, or assistant sender role      | Collapse the item with a **Show** button                              |
| IPTC digital source type for generative AI in page metadata            | Collapse the matching media asset                                     |
| AI editing label, generator hashtag, or caption mentioning AI          | Show a dismissible notice                                             |
| AI topic in a post headline                                            | Show a notice. Enable **Collapse posts about AI** to collapse matches |
| The site files a post under an AI category or tag (**Filed under AI**) | Same as a headline topic                                              |
| Quoted text, code samples, and editable fields                         | Skip these areas                                                      |

Card rules cover TechCrunch, DEV, Lobsters, Stack Overflow, Hacker News, mastodon.social, Magnific and Freepik, and Discourse forums. They also need **Filter all HTTPS sites**. See [filter rules](docs/filters.md).

The general filter uses the visible document structure and embedded JSON-LD. It makes no additional network requests and does not store or upload messages. It cannot verify authorship from writing style. It does not analyze pixels. Missing metadata, changed markup, open or closed shadow roots, frames, HTTP pages, and browser-restricted pages can limit detection. See the [IPTC distinction between generated and edited media](https://iptc.org/news/google-ai-transparency-based-on-iptc-standards/).

## Controls

- A panel marks each match from the general filter. **Why?** shows the rule type and an explanation. **Show** reveals a collapsed item, and **Dismiss** closes a notice. Both work from the keyboard.
- In the popup, **Filter on &lt;host&gt;** turns AntiAI off for that exact hostname. The exception is stored locally, survives reloads, and is independent of the main switch. Settings lists all exceptions.
- **What was found** in the popup groups matches by reason.
- Settings has separate switches: **Collapse labeled content**, **Collapse AI assistant replies**, **Show notices for weaker signals**, and **Collapse posts about AI**.

## Site-specific filters

Google Search hides AI Overviews and AI Mode. Additional rules cover Bing Copilot, DuckDuckGo, Brave Search, Yandex, YouTube, Reddit Answers, Grok on X, and labeled video cards on TikTok and Instagram. The exact host list is in [manifest.json](extension/manifest.json).

### YouTube

- Official AI disclosures hide cards. On a watch page, the extension covers the player, pauses it, and sets its volume to zero. Click to reveal, then start playback and adjust the volume manually.
- **Hide YouTube videos and Shorts about AI** hides strong title matches, including Claude, MCP, and Google Antigravity. This is a topic preference. It does not establish how the video was created.
- **Check YouTube thumbnails and metadata** adds animated covers for weaker clues, including AI tags, possible thumbnail generation, and editing disclosures. Select the cover to reveal it. The × dismisses the notice while keeping the cover. The same effect can appear on the player.
- The metadata check requests public watch HTML and, when needed, JPEG thumbnails from YouTube and i.ytimg.com. Requests omit credentials and referrers. These services still receive the video ID and your IP address. This feature uses extra data. It does not download the video stream. Results are cached in document memory until reload. Disable it in settings to stop these requests.
- Thumbnail checks rely on available metadata and descriptions. There is no pixel classifier or OCR. Labels may be missing, incomplete, or inaccurate.

## Try it locally

Open [website examples](extension/demo/web.html), [thumbnail examples](extension/demo/thumbnails.html), or [video label examples](extension/demo/index.html) from the extracted folder. Demo controls only change their own page.

## Development

The extension runs directly from `extension/`. No build step is required. Run `npm ci` and `npm test` with Node.js 22.13 or later for the test suite. Core controllers coordinate DOM observation and reversible actions. Platform detectors live under `extension/platforms/`. The background script manages optional site access. The popup uses local extension storage.

For selector research, see [Stevo’s AI Blocklist](https://github.com/Stevoisiak/Stevos-AI-Blocklist). Platform references include [YouTube](https://support.google.com/youtube/answer/15447836?hl=en), [TikTok](https://support.tiktok.com/en/using-tiktok/creating-videos/ai-generated-content), and [Meta](https://about.fb.com/news/2024/04/metas-approach-to-labeling-ai-generated-content-and-manipulated-media/).
