export const landing = `
<main id="top">
<header><a class="wordmark" href="#top" aria-label="Michelle Cheng home">m<span>♡</span></a>
<nav aria-label="Main navigation"><a href="#projects">projects</a><a href="#about">about</a><a href="#playground">playground</a></nav><span class="header-note">made with a little love</span></header>
<section class="hero" aria-labelledby="name"><svg class="heart" viewBox="0 0 400 440" aria-hidden="true"><path d="M182 340C70 256 12 135 63 64C100 12 164 96 181 155C235 29 344 9 366 82C397 178 232 262 113 413" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round"/></svg>
<div class="intro"><p class="eyebrow">a little creativity. a lot of heart.</p><h1 id="name">hey, i’m<br><span>michelle.</span></h1><p class="intro-line">Bringing people, play, and good ideas together.</p><p class="position">Production, community &amp; creative things.</p><a class="pill" href="#projects">explore my projects</a></div>
<div class="hero-bottom"><span>Michelle Cheng · a little corner of the internet</span><a href="#playground">take a fishing break ♡</a></div></section>
<section class="projects section" id="projects" aria-labelledby="projects-title">
<div class="section-heading">
<div><p class="eyebrow">things made with care</p><h2 id="projects-title">Selected projects<span>.</span></h2></div><p>For the people.<br>For the fun of it.</p></div>
<div class="project-grid">
<article class="project project-wide">
<div class="project-art event-art" aria-hidden="true"><span>good people. good company.</span><strong>let’s get<br>together ♡</strong><span>mushy_irl / community &amp; events</span></div>
<div class="project-caption"><h3>mushy_irl</h3><p>Freelance events · project management · event planning</p></div></article>
<article class="project">
<div class="project-art fashion-art" aria-hidden="true"><span>wear your personality.</span><strong>PRSM</strong><span>toronto / independent streetwear</span></div>
<div class="project-caption"><h3>PRSM</h3><p>Women’s streetwear · product management · marketing</p></div></article>
<article class="project">
<div class="project-art play-art" aria-hidden="true"><span>everyone starts somewhere.</span><strong>press<br>start ✳</strong><span>play. learn. connect.</span></div>
<div class="project-caption"><h3>Smash Ultimate workshops</h3><p>Community events · a space for beginners and beyond</p></div></article></div></section>
<section class="about section" id="about" aria-labelledby="about-title"><p class="eyebrow">a bit about me</p>
<div><h2 id="about-title">Serious about making<br><span>room for play.</span></h2><p>I’m Michelle. I love the places where games, creativity, and community meet — and the little details that make an experience feel special.</p><p>This little river is one of them. Stay a while, meet the cat, and leave a fish for the next person.</p><a class="text-link" href="#playground">meet me by the river</a></div><span class="about-heart" aria-hidden="true">♡</span></section>
<section class="playground section" id="playground" aria-labelledby="river-title">
<div class="river-intro"><p class="eyebrow">a small moment of play</p><h2 id="river-title">Gone<br><span>fishing.</span></h2><p>No rush. Cast a line with the cat, or draw a tiny fish and send it off with a note for someone else to find.</p><span class="river-note">a little hello, from one stranger to another ♡</span></div>    <section class="game" aria-label="Riverside fishing">
      <div class="scene">
        <canvas id="land" width="144" height="128" aria-hidden="true"></canvas>
        <canvas id="motion" width="144" height="128" aria-hidden="true"></canvas>
        <button id="cat" aria-label="Fish with the black cat" title="Fish with the black cat"></button>
      </div>
      <div class="actions">
        <button id="cast" class="quiet" type="button">Click the cat to fish</button>
        <button id="draw" class="primary" type="button">Draw a fish</button>
      </div>
      <p id="status" role="status"></p>
      <article id="catch" hidden aria-label="Your catch">
        <canvas id="caught-fish" width="16" height="16" role="img" aria-label="A visitor’s pixel fish"></canvas>
        <div><h2>You caught a fish!</h2><p id="caught-note"></p><button id="report" class="quiet">Report catch</button></div>
      </article>
    </section></section>
<footer><a href="#top">michelle<span>♡</span></a><p>Thanks for stopping by. Stay curious, stay playful.</p><a href="#top">back to top</a></footer></main>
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
