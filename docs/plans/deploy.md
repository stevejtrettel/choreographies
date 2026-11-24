# Building the two section pages as deployable folders (plan, 2026-11-23)

Goal: `npm run build:sections` makes two folders, each holding everything its page needs (HTML,
JavaScript, the torus worker, and its map of initial conditions). Steve copies either folder
anywhere on his website and it works, with no settings.

- `output/pages/figure-eight-section/` (map: data/section/figure-eight/starts.bin, 3.2 MB)
- `output/pages/brake-search-section/` (map: data/section/brake-search/starts.bin, 1.5 MB)

Tori are computed live in the worker; no other data. Nothing else in examples/ changes.

## Steps

1. **Data inside the page folder.** The map moves to `<page>/data/starts.bin` in the built folder,
   and the scene loads it by a URL relative to the page (`new URL("data/starts.bin", location.href)`),
   so the folder works wherever it is copied.
2. **Same path in dev.** The dev server serves `/<page>/data/starts.bin` from data/section/<problem>/,
   so dev and the built folder match. (Replaces the current `/section-data/` route.)
3. **Relative asset links.** Build with Vite `base: "./"`.
4. **Build script.** For each of the two pages: a Vite build with that page as the only input into
   `output/pages/<page>/`, then copy its starts.bin into `output/pages/<page>/data/`.
5. **Check.** Serve output/pages/ from a plain static server at a nested path, open both pages:
   map loads, worker starts, tori compute, no 404s.

## Decision for Steve

- Folder names on the site: keep figure-eight-section and brake-search-section, or rename.
