#!/usr/bin/env node
// Rebuilds quiz_engine.html from QuizEngine.jsx.
//
// This project ships as a single static HTML file with no bundler: the JSX
// source (QuizEngine.jsx) is transformed just enough to run directly in a
// browser via Babel Standalone (see the <script type="text/babel"> tag near
// the top of quiz_engine.html), and this script keeps that tag's contents in
// sync with the source file. There is no other build step — quiz_engine.html
// IS the deployable artifact (what actually gets uploaded to GitHub
// Pages/wherever this is hosted).
//
// Run this after every edit to QuizEngine.jsx:
//
//   node tools/build.js
//
// Add --check to Babel-compile the result and fail loudly on a syntax error
// WITHOUT writing anything — a fast sanity check before touching the html:
//
//   node tools/build.js --check
//
// The script now writes the WHOLE page (htmlShell below) with the app precompiled to plain JavaScript, so
// Babel Standalone is no longer loaded.
//
// Requires @babel/core and @babel/preset-react — see tools/package.json
// (run `npm install` inside tools/ once).
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const JSX_PATH = path.join(ROOT, "QuizEngine.jsx");
const HTML_PATH = path.join(ROOT, "quiz_engine.html");

function transform(src) {
  // 1. Drop the ES module import — the browser copy gets React/ReactDOM as
  //    globals from the <script> tags in quiz_engine.html's <head> instead.
  src = src.replace(/^import React.*\n/, "");
  // 2. Babel Standalone's react preset needs the hooks available as plain
  //    identifiers (it doesn't know this is meant to be `React.useState`
  //    etc.), so destructure them up front.
  src = "const { useState, useMemo, useCallback, useId, useEffect, useRef } = React;\n" + src;
  // 3. Strip "export default" — there's no module system in the browser
  //    copy, just a plain function declaration.
  src = src.replace("export default function QuizEngine()", "function QuizEngine()");
  // 4. Mount it.
  src = src.replace(/\n*$/, "") + "\n\nReactDOM.createRoot(document.getElementById(\"root\")).render(<QuizEngine />);\n";
  return src;
}

function main() {
  const checkOnly = process.argv.includes("--check");
  if (!fs.existsSync(JSX_PATH)) {
    console.error(`Can't find ${JSX_PATH}`);
    process.exit(1);
  }
  const src = fs.readFileSync(JSX_PATH, "utf8");
  const transformed = transform(src);

  try {
    const babel = require("@babel/core");
    babel.transform(transformed, { presets: ["@babel/preset-react"], filename: "QuizEngine.jsx" });
  } catch (e) {
    console.error("Babel compile FAILED — not touching quiz_engine.html:\n");
    console.error(e.message);
    process.exit(1);
  }

  if (checkOnly) {
    console.log("Syntax OK (--check passed, no files written).");
    return;
  }

  // Precompile: the browser gets plain JavaScript (no Babel Standalone download, no in-browser compile of the
  // ~800 KB source on every page load), so the page appears quickly even on a slow school laptop.
  const babel = require("@babel/core");
  const compiled = babel.transformSync(transformed, { presets: ["@babel/preset-react"], filename: "QuizEngine.jsx", compact: true, comments: false }).code;
  if (/<\/script/i.test(compiled)) {
    console.error("The compiled code contains a closing script tag, which would end the page's script early.");
    process.exit(1);
  }
  fs.writeFileSync(HTML_PATH, htmlShell(compiled));
  console.log(`Rebuilt ${path.relative(ROOT, HTML_PATH)} from ${path.relative(ROOT, JSX_PATH)} (precompiled, ${Math.round(compiled.length / 1024)} KB of script).`);
}

// The whole page apart from the compiled app. React and ReactDOM still come from the CDN. #loading is shown until
// the app mounts (React replaces the contents of #root), and the watchdog turns a stuck page into a readable
// message instead of a blank screen.
function htmlShell(compiled) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Quiz Templating Engine</title>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js"></script>
<style>
  html, body { margin: 0; padding: 0; background: #e9e9e4; }
  #root { min-height: 100vh; }
  #loading { font-family: system-ui, -apple-system, "Segoe UI", Arial, sans-serif; color: #444; padding: 48px 24px; text-align: center; font-size: 16px; }
  #err-box { display:none; font-family: monospace; padding: 20px; color: #b00; white-space: pre-wrap; background: #fff; border: 2px solid #b00; margin: 20px; max-width: 900px; }
</style>
</head>
<body>
<div id="root"><div id="loading" role="status">Loading the quiz engine&hellip;</div></div>
<div id="err-box"></div>
<script>
  window.__lastErr = '';
  window.addEventListener('error', function(ev) {
    window.__lastErr = (ev.error && ev.error.stack) || ev.message || 'unknown error';
    var box = document.getElementById('err-box');
    box.style.display = 'block';
    box.textContent = 'Script error caught:\\n\\n' + window.__lastErr;
  });
  setTimeout(function() {
    var stuck = document.getElementById('loading');
    if (stuck && !window.__lastErr) {
      var box = document.getElementById('err-box');
      box.style.display = 'block';
      box.textContent = 'The quiz engine did not start. React is loaded from cdnjs.cloudflare.com, which your network may be blocking.';
    }
  }, 8000);
</script>
<script>
${compiled}
</script>
</body>
</html>
`;
}

main();
