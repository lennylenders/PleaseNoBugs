# Adding a widget theme

A theme is one CSS file in [`packages/widget/src/themes/`](../packages/widget/src/themes)
that sets some `--pnb-*` custom properties. Nothing else in the widget has to
change: the layout reads every colour and shape from those properties.

| File | What it is |
|---|---|
| `light.css` | The default, and the reference: it declares **every** token, each with a comment on what it paints. |
| `dark.css`, `pleasenobugs.css`, `nimiq.css`, `nimiq-dark.css` | Other themes. Each sets only what differs from `light`. |
| `index.ts` | The list of themes (`THEMES`) and the order their CSS is applied in. |

## Steps

1. **Design it first** in the Figma widget file, as a new mode of the
   "Widget theme" variable collection. Each variable there is a `--pnb-*`
   token, so the mode is the theme.
2. **Copy the closest theme** to `packages/widget/src/themes/<name>.css`, using
   a short lowercase name, such as `ocean` or `ocean-dark`.
3. **Scope it to its name** and set only the tokens that differ from
   `light.css`:

   ```css
   /* Ocean: deep blue with a coral accent. */
   :host([theme='ocean']) {
     --pnb-bg: #0b1d33;
     --pnb-text: #ffffff;
     --pnb-accent: #ff7a59;
     --pnb-on-accent: #0b1d33;
   }
   ```

   Start with the surfaces (`--pnb-bg`, `--pnb-surface`, `--pnb-surface-2`,
   `--pnb-line`), the ink (`--pnb-text`, `--pnb-text-quiet`) and the accent
   (`--pnb-accent`, `--pnb-on-accent`). Many other tokens follow those by
   themselves; look in `light.css` for the rest.
4. **Register it** in `themes/index.ts`: import the file and add the name to
   `THEMES` and to `themeCss`, in the same place in both. A theme that builds
   on another one (like `nimiq-dark` on `nimiq`) comes after it.
5. **Document it** in the `theme` row of the widget's
   [README](../packages/widget/README.md#attributes-properties-and-events).
6. **Check it**:

   ```bash
   npm test                    # themes.test.ts checks steps 2 to 5
   npm run build
   npm run demo -w pleasenobugs
   ```

   Open http://localhost:5180, choose the theme in the **Theme** menu, and go
   through every screen as Alice, Bob and the Owner: the board, the tiles,
   writing, "Feedback sent!", a conversation, the filter sheet, Settings,
   Updates and the owner's answer page. Check that small text stays readable
   on its ground, and that the glyphs on the coloured dots and tiles do too.
7. **Add a line to the changelog** under Unreleased: "New theme: `<name>`".

## What the tests check

`packages/widget/src/themes.test.ts` fails when:

- a theme in `THEMES` has no file, or a file is not in `THEMES`;
- a theme's rules are not scoped to `:host([theme='<name>'])`;
- a theme sets a token that `light.css` does not declare, which is almost
  always a typo;
- the layout or a theme reads a token nobody declares;
- `styles.css` uses a literal colour instead of a token;
- the widget's README does not mention the theme.

## Offering it on the website

The website's **Make it yours** page offers `light` and `dark` only, from the
switch in `site/src/make-it-yours.html` and `state.dark` in
`site/src/assets/customize.js`. The **More soon** card in `get__styles` is the
place for a new style. Offering more themes there means turning that switch
into a list of `THEMES`, so the page, the preview and the copied code follow
whichever one is picked.

A theme reaches apps with the next release of the `pleasenobugs` package.
