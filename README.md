## Portfolio

Made using next.js, tailwind and three.js.
Not super up to date but giving my best.

### The cubes

One field of cubes plays every part on the home page: landscape, owl, wall of screenshots and landscape again. The scroll position decides which part it is playing.

- `src/components/CubeField/CubeScene.ts` moves and draws the cubes
- `src/components/CubeField/layouts.ts` holds the shapes
- `src/components/CubeField/Sprouts.ts` grows small plants around the cursor in the intro
- elements with `data-cubes-anchor` tell the cubes where to go

Without WebGL or with reduced motion the page falls back to plain images.

### Adding a project

Add a markdown file to `src/content/projects`. With `featured: true` and an `image` it gets a spot on the wall, otherwise it is listed below. The image should be 16:10 and show the app itself on a `#eef3f7` background, so it blends into the white slab. `accent` sets the colour of the light around it. Use a new file name when replacing an image, the old one stays cached.
