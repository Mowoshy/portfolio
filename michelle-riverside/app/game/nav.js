// A soft pink pill glides between the options of a bar as the pointer or keyboard focus moves along it,
// fading in where it first lands and out again when the bar is left. Used on the top bar's links.
function glide(bar, options) {
  const pill = document.createElement('span')
  pill.className = 'hover-pill'
  pill.setAttribute('aria-hidden', 'true')
  bar.prepend(pill)
  bar.classList.add('has-hover-pill')
  let shown = false
  const move = option => {
    if (!shown) pill.style.transitionProperty = 'opacity' // appear in place rather than sliding in from the edge
    pill.style.width = option.offsetWidth + 'px'
    pill.style.transform = `translateX(${option.offsetLeft}px)`
    if (!shown) {pill.offsetWidth; pill.style.transitionProperty = ''}
    pill.classList.add('on')
    shown = true
  }
  const hide = () => {pill.classList.remove('on'); shown = false}
  for (const option of bar.querySelectorAll(options)) {
    option.addEventListener('pointerenter', () => move(option))
    option.addEventListener('focus', () => move(option))
  }
  bar.addEventListener('pointerleave', hide)
  bar.addEventListener('focusout', e => {if (!bar.contains(e.relatedTarget)) hide()})
}
const nav = document.querySelector('header nav')
if (nav) glide(nav, 'a')
