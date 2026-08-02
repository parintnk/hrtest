import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // มี lockfile อยู่ที่ home ด้วย ถ้าไม่ระบุ Turbopack จะเดา root ผิด
  turbopack: { root: __dirname },
}

export default nextConfig
