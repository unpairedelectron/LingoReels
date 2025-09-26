import type { NextApiRequest, NextApiResponse } from 'next'
import fs from 'fs'
import path from 'path'

export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  try {
    const pkgPath = path.join(process.cwd(), 'package.json')
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
    return res.status(200).json({ version: pkg.version || '0.0.0', env: process.env.NODE_ENV || 'development' })
  } catch {
    return res.status(200).json({ version: '0.0.0', env: process.env.NODE_ENV || 'development' })
  }
}
