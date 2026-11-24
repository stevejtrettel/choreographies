# Figure-eight section demo (plan, 2026-11-22)

A polished page for collaborators: Simó's section around the figure eight. Lives in the repo
first (`examples/eight-section/`), built so it can later be hosted as a plain link.

## Panels (linked)

1. **Simó's picture**: starts on 𝒞₂ (v₁ = v₂ = −½v₃, labelled by v₃ = (ẋ₃, ẏ₃)), his fig. 2 axes.
   Default coloring his (survived / not); chaos (frequency drift) as a switch. E, H3, data 1–5
   labelled. Click a start to select it.
2. **Section 𝒞** (4D: ẋ₂, ẏ₂, ẋ₃, ẏ₃), tori of the selected starts. Two modes:
   - 2D: any two coordinates (default body 3, his fig. 5 right);
   - 3D: three coordinates, color by the fourth, rotatable.
   Clicking a dot selects its orbit.
3. **Orbit**: the three bodies moving (fixed frame) for the selected start; the torus fills in as
   it plays.

## Text

Title and terse panel labels only. Everything else (setup, Simó's quotes p. 211, citation, colors,
the ẏ₂ = −½ẏ₃ footnote) behind an ⓘ.

## Data

One small prepacked bundle (not the 190 MB survey): map colors per start, plus tori for a curated
set. Other tori / orbits computed live in the browser (≈ 2 s for 5000 iterates).

## Order

Prototypes in `slop/prototypes/eight-demo/` first (see its NOTES.md): the 3D torus view, then the
orbit panel, then assembly.
