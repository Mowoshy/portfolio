import { Inter } from 'next/font/google'
import localFont from 'next/font/local'
import './style.css'
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' })
// FOT-Seurat Pro B, cut down to Latin characters, for the hero title.
const seurat = localFont({ src: './fonts/seurat-pro-b.woff2', weight: '700', display: 'swap', variable: '--font-seurat' })
export const metadata = {title:'Michelle Cheng', description:'Michelle Cheng’s portfolio and a small place to go fishing.'}
export default function Layout({children}) {
  return <html lang="en"><body className={`${inter.variable} ${seurat.variable}`}>{children}</body></html>
}
