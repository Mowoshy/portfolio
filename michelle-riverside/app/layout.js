import { Inter } from 'next/font/google'
import './style.css'
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' })
export const metadata = {title:'Michelle Cheng', description:'Michelle Cheng’s portfolio and a small place to go fishing.'}
export default function Layout({children}) {
  return <html lang="en"><body className={inter.variable}>{children}</body></html>
}
