export const landing = `
<main id="top">
<div id="loader" class="loader" role="status"><p>Loading, thanks for your patience :)</p></div>
<header>
<nav aria-label="Main navigation"><a href="#projects">projects</a><a href="#about">about</a><a href="#playground">playground</a></nav><span class="header-note">made with a little love</span></header>
<section class="hero" aria-labelledby="name">
<div class="intro"><h1 id="name" class="signature"><span class="signature-name">Michelle</span> <span class="signature-line">Game Producer by Day, Spider-Man by Night</span></h1></div>
<section class="game" id="playground" aria-label="Riverside fishing">
      <div class="scene">
        <canvas id="world" aria-hidden="true"></canvas>
        <button id="cat" aria-label="Fish with the black cat" title="Fish with the black cat"></button>
      </div>
      <p id="status" role="status"></p>
      <article id="catch" hidden aria-label="Your catch">
        <canvas id="caught-fish" width="16" height="16" role="img" aria-label="A visitor’s pixel fish"></canvas>
        <div><h2>You caught a fish!</h2><p id="caught-note"></p><button id="report" class="quiet">Report catch</button></div>
      </article>
    </section>
<div class="scene-menu">
<div class="scene-buttons"><button id="draw" class="round-button" type="button" aria-label="Draw a fish" title="Draw a fish"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 4.5l4 4L8 20H4v-4z" fill="var(--paper)"/><path d="M13 7l4 4M4 16l4 4"/></svg></button><button id="mood-toggle" class="round-button" type="button" aria-expanded="false" aria-controls="mood" aria-label="Scene settings: time, weather and season" title="Time, weather and season"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M9 1.8v1.4M3.4 3.4l1 1M1.8 8h1.4M14.6 3.4l-1 1"/><path d="M7.5 20h10a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.3A2.9 2.9 0 0 0 7.5 20z" fill="var(--paper)"/></svg></button></div>
<div id="mood" class="mood" hidden>
        <div class="segmented" role="group" aria-label="Time of day"><button type="button" data-time="day" aria-pressed="false">Day</button><button type="button" data-time="sunset" aria-pressed="true">Sunset</button><button type="button" data-time="night" aria-pressed="false">Night</button></div>
        <div class="segmented" role="group" aria-label="Weather"><button type="button" data-weather="clear" aria-pressed="true">Clear</button><button type="button" data-weather="rain" aria-pressed="false">Rain</button><button type="button" data-weather="snow" aria-pressed="false">Snow</button></div>
        <div class="segmented" role="group" aria-label="Season"><button type="button" data-season="spring" aria-pressed="false">Spring</button><button type="button" data-season="summer" aria-pressed="false">Summer</button><button type="button" data-season="fall" aria-pressed="false">Fall</button><button type="button" data-season="winter" aria-pressed="false">Winter</button></div>
      </div>
</div>
<div id="music" class="music" role="group" aria-label="Music player">
<div id="music-video-window" class="music-video" hidden><div id="music-video"></div></div>
<div class="lcd"><div class="lcd-screen">
<div class="lcd-strip" aria-hidden="true"><span class="lcd-tag lcd-note"><svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" fill="currentColor"><path d="M9 17.5V5l10-2v12.5"/><circle cx="6.5" cy="17.5" r="2.6"/><circle cx="16.5" cy="15.5" r="2.6"/></svg></span><span class="lcd-tag">LO<br>FI</span><span class="lcd-tag">ST<br>EO</span><span class="lcd-battery"><i></i><i></i><i></i></span></div>
<div class="lcd-title"><span id="music-title" aria-live="polite">Riverside Drift</span></div>
<div class="lcd-row"><span class="lcd-state" aria-hidden="true"></span><button id="music-volume" class="lcd-volume" type="button" aria-label="Volume 75%, press to change" title="Volume"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="currentColor"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span id="music-level">75</span></button><span class="lcd-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>
</div></div>
<div class="music-keys">
<button id="music-prev" type="button" aria-label="Previous song" title="Previous song"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor"><path d="M6 5h2.4v14H6z"/><path d="M19 5.5v13L9.5 12z"/></svg></button>
<button id="music-play" type="button" aria-pressed="false" aria-label="Play music" title="Play music"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M3.5 5.5v13l8.5-6.5z"/><path d="M14 5.5h2.6v13H14zM18.4 5.5H21v13h-2.6z"/></svg></button>
<button id="music-next" type="button" aria-label="Next song" title="Next song"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor"><path d="M15.6 5H18v14h-2.4z"/><path d="M5 5.5v13l9.5-6.5z"/></svg></button>
</div>
</div>
</section>
<section class="projects section" id="projects" aria-labelledby="projects-title">
<div class="section-heading">
<div><p class="eyebrow">lorem ipsum dolor</p><h2 id="projects-title">Lorem ipsum<span>.</span></h2></div><p>Dolor sit amet.<br>Consectetur adipiscing.</p></div>
<div class="project-grid">
<article class="project project-wide">
<div class="project-art event-art" aria-hidden="true"><span>sed do eiusmod tempor.</span><strong>lorem<br>ipsum</strong><span>dolor sit / amet consectetur</span></div>
<div class="project-caption"><h3>Lorem ipsum</h3><p>Dolor sit amet · consectetur · adipiscing elit</p></div></article>
<article class="project">
<div class="project-art fashion-art" aria-hidden="true"><span>ut labore et dolore.</span><strong>LOREM</strong><span>magna / aliqua enim</span></div>
<div class="project-caption"><h3>Dolor sit</h3><p>Sed do eiusmod · tempor incididunt · ut labore</p></div></article>
<article class="project">
<div class="project-art play-art" aria-hidden="true"><span>quis nostrud exercitation.</span><strong>ipsum<br>dolor ✳</strong><span>ullamco. laboris. nisi.</span></div>
<div class="project-caption"><h3>Amet consectetur</h3><p>Ut enim ad minim veniam · quis nostrud exercitation</p></div></article></div></section>
<section class="about section" id="about" aria-labelledby="about-title"><p class="eyebrow">lorem ipsum</p>
<div><h2 id="about-title">Lorem ipsum dolor<br><span>sit amet elit.</span></h2><p>Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.</p><p>Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.</p><a class="text-link" href="#playground">lorem ipsum dolor</a></div></section>

<footer><a href="#top">lorem</a><p>Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p><a href="#top">back to top</a></footer></main>
<dialog id="editor" aria-labelledby="editor-title">
  <div class="dialog-head"><h2 id="editor-title">Draw a fish</h2><button id="close" class="quiet" aria-label="Close fish editor">Close</button></div>
  <div class="drawing">
    <canvas id="grid" width="256" height="256" tabindex="0" aria-label="16 by 16 drawing grid. Use arrow keys to move and Space to paint."></canvas>
    <div class="tools"><canvas id="preview" width="16" height="16" role="img" aria-label="Fish preview"></canvas>
<div id="palette" aria-label="Colours"></div>
      <button id="erase" class="quiet" aria-pressed="false">Eraser</button><button id="undo" class="quiet">Undo</button><button id="clear" class="quiet">Clear</button>
    </div>
  </div>
  <label for="note">Leave a note <span>Optional · 140 characters</span></label>
  <textarea id="note" maxlength="140" rows="2"></textarea>
  <p id="editor-status" role="status"></p>
  <button id="release" class="primary">Release into the river</button>
</dialog>`
