import Script from 'next/script'
import { landing } from './landing.js'
export default function Page() {
  return <><div dangerouslySetInnerHTML={{__html:landing}}/><Script src="/river.js" type="module" strategy="afterInteractive"/></>
}
