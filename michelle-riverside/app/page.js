import Game from './game/Game.js'
import { landing } from './landing.js'
export default function Page() {
  return <><div dangerouslySetInnerHTML={{__html:landing}}/><Game/></>
}
