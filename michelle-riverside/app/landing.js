export const landing = `
<main>
  <header><a href="/" aria-label="Michelle Cheng home">MC<span>.</span></a><span class="header-label">Portfolio</span></header>
  <div class="hero">
    <section class="intro" aria-labelledby="name">
      <h1 id="name">Michelle<br>Cheng<span>.</span></h1>
      <p class="position">[Your position here]</p>
    </section>
    <section class="game" aria-label="Riverside fishing">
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
    </section>
  </div>
</main>
<dialog id="editor" aria-labelledby="editor-title">
  <div class="dialog-head"><h2 id="editor-title">Draw a fish</h2><button id="close" class="quiet" aria-label="Close fish editor">Close</button></div>
  <div class="drawing">
    <canvas id="grid" width="256" height="256" tabindex="0" aria-label="16 by 16 drawing grid. Use arrow keys to move and Space to paint."></canvas>
    <div class="tools"><canvas id="preview" width="16" height="16" role="img" aria-label="Fish preview"></canvas><div id="palette" aria-label="Colours"></div>
      <button id="erase" class="quiet" aria-pressed="false">Eraser</button><button id="undo" class="quiet">Undo</button><button id="clear" class="quiet">Clear</button>
    </div>
  </div>
  <label for="note">Leave a note <span>Optional · 140 characters</span></label>
  <textarea id="note" maxlength="140" rows="2"></textarea>
  <p id="editor-status" role="status"></p>
  <button id="release" class="primary">Release into the river</button>
</dialog>`
