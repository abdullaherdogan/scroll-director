# ScrollDirector website

A static introduction and documentation site for GitHub Pages. Four HTML pages share a small stylesheet and JavaScript file. Previews use the actual built ScrollDirector engine, including a native nested scroll container controlled by each preview slider. There is no backend, remote font dependency or asset CDN.

## Build and check

```sh
npm run build
npm run website:build
npm run website:check
```

The output is `website/dist/`. Open it through your existing static server. The repository root `index.html` links/redirects to this built website. These commands do not start a server. Build uses Node and the standard `tar` and `zip` utilities; checks also use `unzip`. These utilities are provided on the intended macOS development environment and GitHub's Ubuntu runner.

The generated site includes:

- `index.html`: a native scroll introduction built with ScrollDirector, followed by installation and framework snippets. The three scenes and their motion are defined in `story.js`. With reduced motion or JavaScript disabled, the scenes appear in normal document order.
- `guide.html`: installation, a first story, timing, camera/layers, navigation and accessibility.
- `examples.html`: four interactive presets, all six transition types and reduced-motion preview.
- `reference.html`: public options, tracks, controls/events and pure timeline API.
- `demo/index.html`: the separate original full-scroll story.
- `downloads/`: a freshly generated npm-compatible package tarball, standalone browser example ZIP and complete source ZIP.

Downloads are real generated files. The npm package is labeled as an unpublished development preview. Source links point to the downloadable source archive until a GitHub repository is configured. Browser ZIPs contain their own library/styles/assets and a working HTML example.

## Set the GitHub repository later

No repository name is hardcoded into the website. Choose one of these when it is known:

```sh
SCROLL_DIRECTOR_REPOSITORY=owner/repository npm run website:build
```

Alternatively, add a real GitHub `repository` field to `package.json`. On GitHub Actions, the workflow uses `GITHUB_REPOSITORY` automatically, so the header and footer link to that repository without local configuration. The site uses relative asset URLs and works at the domain root or under a repository path.

## GitHub Pages

1. Push the project, including the lockfile and `.github/workflows/pages.yml`, to your chosen GitHub repository.
2. In **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
3. Run the **Documentation website** workflow, or push to `main` / `master`.

The workflow builds and checks the static site, uploads only `website/dist/` and deploys it to Pages. It uses the built-in GitHub token; no personal token is stored. The repository has not been created or pushed, and the workflow has not been run on GitHub during local preparation.

See GitHub's [custom workflows for Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) for deployment requirements.

## QA

`website:check` intercepts a synthetic HTTPS origin using Playwright, without a server. It exercises an arbitrary repository subpath, runtime previews, source tabs, clipboard contents, all local links/anchors, downloadable archive responses, example presets/transitions, reduced motion, mobile navigation, overflow and the separate full-scroll demo. ZIP integrity is checked with `unzip`. Screenshots are written to `artifacts/website/` for visual review. A local Chrome or matching Playwright Chromium installation is needed.

The downloadable package can be checked with the existing consumer test:

```sh
PACKAGE_ARCHIVE="$PWD/website/dist/downloads/scroll-director-0.1.0.tgz" node tests/package.mjs
```

The website source lives in `layout.html`, `pages/`, `styles.css`, `app.js` and `content.mjs`. Edit those files, then rebuild; `website/dist/` is generated and ignored by Git.

The home page uses `story.css`, `story.js` and `assets/fjord.jpg`. The photograph was created with the built-in ImageGen tool and compressed for the static site.

> Use case: photorealistic-natural. Asset: full-bleed landscape for a scroll animation library website, no text or UI. Landscape 16:9 if possible. An analog expedition photograph of an immense dark, sculptural coastal mountain range above a fjord in Iceland or Norway, viewed from across the valley. High distinctive triangular rocky peak on right-center, low bands of cloud wrapping its base, black foreground ridge. Pale neutral gray overcast sky, cold charcoal shadows, restrained warm silver light picking up rough rock at right. Left and lower-left much darker and low contrast for cream headline to be added separately; drama and lit texture to the right. Cinematic 35mm black-and-white documentary photography, authentic rocky detail, layered depth, broad composed whole, soft grain. Real landscape, no fantastical mood, no person, no stock-photo sunset, no graphic shapes, no text, no marks or borders.
