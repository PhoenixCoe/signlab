# SignLab

A road sign designer for the United Kingdom (TSRGD 2016 and the Traffic Signs Manual)
and the United States (MUTCD 11th Edition). Everything is drawn as vector paths in the browser.

## Run it

    npm ci
    npm run dev       # local development
    npm test
    npm run build     # static site in dist/

## Publishing

Pushing to `main` builds the site and publishes it with GitHub Pages
(`.github/workflows/deploy.yml`). One-time setup in the repository:
**Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Alphabets

| Alphabet | Source |
| --- | --- |
| Transport Heavy | Bundled (traced from the DfT working drawings, OGL) |
| Transport Medium | **Not bundled.** Load your own font file in the app; it stays on your device |
| Motorway | Not yet available |
| FHWA Series B, C, D, E, E(M), F | Bundled (Roadgeek 2014 recreation, MIT) |

## Checking status

`rules/` records what has been read from the official documents and where. A layout that has
not yet been checked against its official drawing is not claimed to be compliant.
SignLab is not an official tool and is not endorsed by the Department for Transport or the FHWA.

See `THIRD_PARTY.md` for credits and licences.
