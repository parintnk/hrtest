import type { Metadata } from 'next'
import { IBM_Plex_Sans_Thai, Fira_Code } from 'next/font/google'
import './globals.css'

const plexThai = IBM_Plex_Sans_Thai({
  variable: '--font-plex-thai',
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
})

// Fira Code สำหรับตัวเลข/โค้ด ตามชุด typography ของ Data-Dense Dashboard
// (ตัวหนังสือไทยยังใช้ IBM Plex Sans Thai เพราะ Fira ไม่มี glyph ไทย)
const firaCode = Fira_Code({
  variable: '--font-fira-code',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
})

export const metadata: Metadata = {
  title: 'Recruit Pipeline',
  description: 'ระบบคัดกรองผู้สมัครของทีม HR',
}

// รันก่อน paint เพื่อไม่ให้จอกระพริบขาวก่อนสลับเป็น dark
const THEME_SCRIPT = `(()=>{try{const t=localStorage.getItem('theme');const d=t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=d?'dark':'light'}catch{}})()`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th" className={`${plexThai.variable} ${firaCode.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  )
}
