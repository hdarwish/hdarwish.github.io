# The home page

`index.html` holds the words, the projects and the styles. `home/` holds what moves:

- `home.js`: light or dark, the newest posts and videos, the small quiz, and the rule that only the scene on screen runs.
- `switch.js`: the small simulated service behind the headline.
- `floor.js`: draws the projects listed in `index.html` as a floor, and the jobs as four cities.

The accent is the blue in `accent.css`, which the blog list uses too. The daily posts carry their own copy of it.

To add a project, add an `<li data-box>` to one of the areas in `index.html`. To remove one, delete its `<li>` and any `data-with` that names it.

Posts come from `blog/posts.json`. Videos come from `home/videos.json`, which `python3 home/refresh-videos.py` updates from the channel's public feed.

## Made of

- Archivo, SIL Open Font License 1.1, subset to Latin.
- `img/yt-*.webp`: thumbnails from the HafsDeepDives channel.
- `img/media-flow.webp` and `img/tinytell-icon.webp`: smaller copies of files already on this site.
- `img/herald.webp`: herald.hafs.dev on 1 January 2027.
- Drawings and code: made for this page.
