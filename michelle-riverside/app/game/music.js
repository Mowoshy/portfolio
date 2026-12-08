// A little retro pocket music player in the hero's bottom left corner. The songs are written here and played live with the
// Web Audio API: soft electric-piano chords, a round bass, brushed drums, a sparse melody and a hush of vinyl
// crackle, all through a gentle low-pass so it sits back like lo-fi. Nothing sounds until play is pressed.

const songs = [
  {
    title: 'Riverside Drift', bpm: 76, seed: 11,
    // one chord a bar, as MIDI notes
    chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]],
    scale: [60, 62, 64, 67, 69, 72, 74, 76],
  },
  {
    title: 'Cherry Blossom Hours', bpm: 70, seed: 29,
    chords: [[51, 55, 58, 62], [48, 51, 55, 58, 62], [44, 48, 51, 55], [46, 51, 53, 56]],
    scale: [63, 65, 67, 70, 72, 75, 77, 79],
  },
  {
    title: 'Lanterns on the Lake', bpm: 82, seed: 47,
    chords: [[45, 48, 52, 55, 59], [50, 54, 57, 60, 64], [43, 47, 50, 54], [48, 52, 55, 59]],
    scale: [64, 67, 69, 71, 72, 74, 76, 79],
  },
]

const el = id => document.getElementById(id)
const playButton = el('music-play'), nextButton = el('music-next'), prevButton = el('music-prev'), title = el('music-title'), player = el('music')
const volumeButton = el('music-volume'), levelText = el('music-level'), bars = [...document.querySelectorAll('.lcd-bars i')]
const levels = [75, 100, 25, 50] // each press of the volume steps on to the next
let level = 0, meter = null, meterData = null, drawing = 0
const hz = note => 440 * 2 ** ((note - 69) / 12)

let audio = null, out = null, noise = null, crackle = null
let song = 0, step = 0, nextTime = 0, timer = 0, playing = false, random = Math.random

function seeded(seed) {
  return () => {seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296}
}

function setUp() {
  audio = new AudioContext()
  const squeeze = audio.createDynamicsCompressor()
  squeeze.threshold.value = -18; squeeze.ratio.value = 3
  const warm = audio.createBiquadFilter()
  warm.type = 'lowpass'; warm.frequency.value = 2600; warm.Q.value = .4
  out = audio.createGain()
  out.gain.value = 0
  const volume = audio.createGain()
  volume.gain.value = levels[level] / 100
  out.connect(warm).connect(squeeze).connect(volume).connect(audio.destination)
  out.volume = volume
  // The screen's little spectrum reads the music as it plays
  meter = audio.createAnalyser()
  meter.fftSize = 64; meter.smoothingTimeConstant = .75
  meterData = new Uint8Array(meter.frequencyBinCount)
  squeeze.connect(meter)
  // Two seconds of white noise, shared by the drums and the crackle
  noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  // Vinyl: a faint hiss with the odd pop
  const pops = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate), d = pops.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * .012 + (Math.random() < .0004 ? (Math.random() - .5) * .5 : 0)
  crackle = audio.createBufferSource()
  crackle.buffer = pops; crackle.loop = true
  const hiss = audio.createBiquadFilter()
  hiss.type = 'highpass'; hiss.frequency.value = 1500
  const faint = audio.createGain()
  faint.gain.value = .5
  crackle.connect(hiss).connect(faint).connect(out)
  crackle.start()
}

// One soft electric-piano note: a sine with a quieter octave above, a quick touch and a long fade
function key(note, time, length, loud = .06) {
  for (const [ratio, gain, type] of [[1, 1, 'sine'], [2, .3, 'triangle']]) {
    const osc = audio.createOscillator(), env = audio.createGain()
    osc.type = type
    osc.frequency.value = hz(note) * ratio
    osc.detune.value = (random() - .5) * 8
    env.gain.setValueAtTime(0, time)
    env.gain.linearRampToValueAtTime(loud * gain, time + .015)
    env.gain.exponentialRampToValueAtTime(.0001, time + length)
    osc.connect(env).connect(out)
    osc.start(time); osc.stop(time + length + .05)
  }
}
function bass(note, time, length) {
  const osc = audio.createOscillator(), env = audio.createGain()
  osc.type = 'sine'
  osc.frequency.value = hz(note)
  env.gain.setValueAtTime(0, time)
  env.gain.linearRampToValueAtTime(.16, time + .02)
  env.gain.exponentialRampToValueAtTime(.0001, time + length)
  osc.connect(env).connect(out)
  osc.start(time); osc.stop(time + length + .05)
}
function lead(note, time, length) {
  const osc = audio.createOscillator(), env = audio.createGain(), wobble = audio.createOscillator(), depth = audio.createGain()
  osc.type = 'triangle'
  osc.frequency.value = hz(note)
  wobble.frequency.value = 5; depth.gain.value = 4 // a little vibrato
  wobble.connect(depth).connect(osc.frequency)
  env.gain.setValueAtTime(0, time)
  env.gain.linearRampToValueAtTime(.035, time + .06)
  env.gain.exponentialRampToValueAtTime(.0001, time + length)
  osc.connect(env).connect(out)
  osc.start(time); wobble.start(time)
  osc.stop(time + length + .05); wobble.stop(time + length + .05)
}
function kick(time) {
  const osc = audio.createOscillator(), env = audio.createGain()
  osc.frequency.setValueAtTime(110, time)
  osc.frequency.exponentialRampToValueAtTime(42, time + .14)
  env.gain.setValueAtTime(.32, time)
  env.gain.exponentialRampToValueAtTime(.0001, time + .32)
  osc.connect(env).connect(out)
  osc.start(time); osc.stop(time + .35)
}
function brush(time, loud, length, tone) {
  const src = audio.createBufferSource(), shape = audio.createBiquadFilter(), env = audio.createGain()
  src.buffer = noise
  shape.type = tone > 4000 ? 'highpass' : 'bandpass'; shape.frequency.value = tone
  env.gain.setValueAtTime(loud, time)
  env.gain.exponentialRampToValueAtTime(.0001, time + length)
  src.connect(shape).connect(env).connect(out)
  src.start(time, random() * 1.5); src.stop(time + length + .02)
}

// Writes out one sixteenth of the current song
function play(time) {
  const {chords, scale} = songs[song]
  const bar = Math.floor(step / 16) % chords.length, at = step % 16
  const chord = chords[bar], beat = 60 / songs[song].bpm
  if (at === 0) chord.forEach((n, i) => key(n, time + i * .012, beat * 3.6)) // a lazy strum
  if (at === 10) chord.slice(1).forEach(n => key(n + 12, time, beat * 1.4, .03))
  if (at === 0 || at === 8) bass(chord[0] - 12, time, beat * 1.6)
  if (at === 14) bass(chord[0] - 5, time, beat * .5)
  if (at === 0 || at === 7 || at === 10) kick(time)
  if (at === 4 || at === 12) brush(time, .09, .22, 1800)
  if (at % 2 === 0) brush(time, at % 4 ? .018 : .03, .05, 7000)
  // The melody comes in after the first time round, a few notes a bar picked from the song's scale
  if (step >= chords.length * 16 && [2, 6, 9, 13].includes(at) && random() < .55) {
    lead(scale[Math.floor(random() * scale.length)], time, beat * (.8 + random()))
  }
}

function schedule() {
  const sixteenth = 60 / songs[song].bpm / 4
  while (nextTime < audio.currentTime + .15) {
    const swing = step % 2 ? sixteenth * .18 : 0 // late offbeats, for a laid-back feel
    play(nextTime + swing)
    nextTime += sixteenth
    step++
  }
}

// Nine bars from bass to treble, spaced the way we hear pitch (closer at the bottom) and lifted toward the top,
// where the music is quieter; redrawn each frame while playing
const bands = [1, 2, 3, 4, 5, 7, 9, 12, 16]
function draw() {
  meter.getByteFrequencyData(meterData)
  bars.forEach((bar, i) => {bar.style.height = Math.min(14, Math.max(2, Math.round(meterData[bands[i]] / 255 * 14 * (1 + i * .22)))) + 'px'})
  drawing = playing ? requestAnimationFrame(draw) : 0
}

// The player rotates through the songs in public/music, in order, looping back to the first after the last.
// Each plays through the same volume as the written songs, and the screen's spectrum reads it as it plays.
// If a file can't be played, the songs written above play instead.
const TRACKS = [
  {title: 'The Roost', artist: 'Manaka Kataoka & Atsuko Asahi', src: '/music/001. The Roost.mp3'},
  {title: 'Tales of Symphonia', artist: 'Motoi Sakuraba, Shinji Tamura & Takeshi Arai', src: '/music/002. TALES OF SYMPHONIA.mp3'},
]
const track = new Audio()
track.preload = 'auto'
track.crossOrigin = 'anonymous'
let useFiles = TRACKS.length > 0, current = 0, wired = false, touched = false

function load(i) {
  current = (i + TRACKS.length) % TRACKS.length
  track.src = encodeURI(TRACKS[current].src)
}
// The file joins the sound graph once (Web Audio allows one source per element), skipping the written songs' low-pass
function wire() {
  if (wired) return
  wired = true
  if (!audio) setUp()
  const source = audio.createMediaElementSource(track)
  source.connect(out.volume)
  source.connect(meter)
}
track.addEventListener('ended', () => {load(current + 1); track.play()})
track.addEventListener('error', () => {
  if (!useFiles) return
  useFiles = false
  const wasPlaying = playing
  playing = false
  if (wasPlaying) startSong()
  else show()
})

// The screen rolls the song and artist round and round: two copies side by side, slid one copy's width and repeated,
// so the join never shows. Only the first copy is read out.
let shown = ''
function roll(text) {
  if (text === shown) return
  shown = text
  const copy = hidden => {const part = document.createElement('span'); part.textContent = text; if (hidden) part.setAttribute('aria-hidden', 'true'); return part}
  title.replaceChildren(copy(false), copy(true))
  title.style.setProperty('--roll', Math.max(6, text.length * .32) + 's')
}
function show() {
  const item = useFiles ? TRACKS[current] : songs[song]
  roll(item.artist ? `${item.title} - ${item.artist}` : item.title)
  levelText.textContent = levels[level]
  volumeButton.setAttribute('aria-label', `Volume ${levels[level]}%, press to change`)
  if (!playing) bars.forEach(bar => {bar.style.height = ''})
  player.classList.toggle('playing', playing)
  playButton.setAttribute('aria-pressed', playing)
  playButton.setAttribute('aria-label', playing ? 'Pause music' : 'Play music')
  playButton.title = playing ? 'Pause music' : 'Play music'
}

function startSong() {
  if (!audio) setUp()
  audio.resume()
  random = seeded(songs[song].seed)
  step = 0
  nextTime = audio.currentTime + .08
  out.gain.cancelScheduledValues(audio.currentTime)
  out.gain.setTargetAtTime(.8, audio.currentTime, .3) // fade in
  clearInterval(timer)
  timer = setInterval(schedule, 25)
  playing = true
  show()
  if (!drawing) drawing = requestAnimationFrame(draw)
}
function stopSong() {
  playing = false
  clearInterval(timer)
  out.gain.cancelScheduledValues(audio.currentTime)
  out.gain.setTargetAtTime(0, audio.currentTime, .15) // fade out, then rest
  setTimeout(() => {if (!playing) audio.suspend()}, 900)
  show()
}

function playFile() {
  wire()
  audio.resume()
  playing = true
  show()
  track.play().catch(() => {playing = false; show()})
  if (!drawing) drawing = requestAnimationFrame(draw)
}
function pauseFile() {
  track.pause()
  playing = false
  show()
}

playButton.addEventListener('click', () => {
  touched = true
  if (useFiles) playing ? pauseFile() : playFile()
  else playing ? stopSong() : startSong()
})
function skip(by) {
  if (useFiles) {
    load(current + by)
    if (playing) playFile()
    else show()
    return
  }
  song = (song + by + songs.length) % songs.length
  if (playing) startSong()
  else show()
}
nextButton.addEventListener('click', () => skip(1))
prevButton.addEventListener('click', () => skip(-1))
volumeButton.addEventListener('click', () => {
  level = (level + 1) % levels.length
  if (audio) out.volume.gain.setTargetAtTime(levels[level] / 100, audio.currentTime, .05)
  show()
})
// The first song is loaded with the page and starts at the visitor's first click, tap or key press anywhere (browsers
// allow no sound before then). Pressing the player's own keys first leaves the choice to them.
function firstTouch(e) {
  removeEventListener('pointerdown', firstTouch, true); removeEventListener('keydown', firstTouch, true)
  if (touched || player.contains(e.target)) return
  touched = true
  useFiles ? playFile() : startSong()
}
addEventListener('pointerdown', firstTouch, true)
addEventListener('keydown', firstTouch, true)
if (useFiles) load(0)
show()
