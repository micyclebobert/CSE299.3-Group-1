Title: Design tokens, light/dark themes, CSS extraction

Summary:
Moved all CSS from index.html into src/ui/style/{tokens,shell,controls}.css (static links). tokens.css defines --simqc-* colours for [data-theme=dark] (default) and [data-theme=light], plus type scale, 4px spacing scale, radii and gate-family colours. A tiny head script sets data-theme from localStorage before paint. theme.js now exports darkTheme, lightTheme, themes, getTheme, getActiveTheme, themeToCssVariables; `theme` stays the dark palette. Canvas and inspector views use getActiveTheme(). Added src/ui/shell/themeToggle.js (persisted toggle button #btn-theme) with tests, and tokens.test.js checking tokens.css agrees with theme.js. Buttons/tabs/inputs restyled VS Code-like.
