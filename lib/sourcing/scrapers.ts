import { readFile } from 'node:fs/promises'
import path from 'node:path'
import * as cheerio from 'cheerio'
import { ApifyClient } from 'apify-client'
import type { Source } from '@/lib/types'

export type ScrapedProfile = { source: Source; source_url: string; payload: unknown; is_fixture: boolean }

/** โพสต์ประกาศรับสมัครงาน ไม่ใช่คนหางาน — ต้องกรองทิ้งก่อนส่งเข้า AI */
const HIRING_POST = /(รับสมัคร|เปิดรับสมัคร|หาเพื่อนร่วมทีม|ต้องการรับ|we are hiring|we're hiring|join our team|urgently hiring)/i

const FB_GROUP_URL = process.env.FB_GROUP_URL ?? 'https://www.facebook.com/groups/thaiprogrammer'

/**
 * แต่ละแหล่งเปิด/ปิดของจริงไม่พร้อมกัน — JobBKK ต้องเปิดเองเสมอเพราะติด robots.txt
 * ส่วน LinkedIn/Facebook ใช้ของจริงได้ทันทีที่มี APIFY_TOKEN
 */
export function usingFixtures(source?: Source) {
  if (process.env.USE_FIXTURE_SCRAPER === 'true') return true
  if (source === 'jobbkk') return process.env.JOBBKK_LIVE !== 'true'
  return !process.env.APIFY_TOKEN
}

export async function scrape(source: Source, keywords: string[], limit = 10): Promise<ScrapedProfile[]> {
  if (usingFixtures(source)) return fromFixture(source, limit)
  if (source === 'linkedin') return scrapeLinkedIn(keywords, limit)
  if (source === 'facebook') return scrapeFacebookGroup(limit)
  return scrapeJobBkk(keywords, limit)
}

async function fromFixture(source: Source, limit: number): Promise<ScrapedProfile[]> {
  const file = path.join(process.cwd(), 'fixtures', `${source}.json`)
  const items = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>[]
  return items
    .filter((item) => source !== 'facebook' || !HIRING_POST.test(String(item.text ?? '')))
    .slice(0, limit)
    .map((item) => ({ source, source_url: urlOf(source, item), payload: item, is_fixture: true }))
}

function urlOf(source: Source, item: Record<string, unknown>): string {
  const url = source === 'linkedin' ? item.linkedinUrl : item.url
  return String(url ?? '')
}

function apify() {
  return new ApifyClient({ token: process.env.APIFY_TOKEN })
}

/** actor เป็นแบบ pay-per-event: maxItems ไม่ได้คุมค่าใช้จ่าย ต้องใช้ maxTotalChargeUsd */
const MAX_CHARGE_USD = Number(process.env.APIFY_MAX_CHARGE_USD ?? 1)

async function runActor(actorId: string, input: unknown): Promise<Record<string, unknown>[]> {
  const client = apify()
  const run = await client.actor(actorId).start(input, { maxTotalChargeUsd: MAX_CHARGE_USD })
  // ponytail: รอแบบ bounded ใน request เดียว — ถ้า actor ช้ากว่านี้ประจำ ค่อยย้ายไป Apify webhook
  const finished = await client.run(run.id).waitForFinish({ waitSecs: 240 })
  if (finished?.status !== 'SUCCEEDED') {
    throw new Error(`Apify run ${finished?.status ?? 'UNKNOWN'} (${actorId}): ${finished?.statusMessage ?? '-'}`)
  }
  const { items } = await client.dataset(finished.defaultDatasetId).listItems()
  // actor บางตัวจบแบบ SUCCEEDED ทั้งที่ไม่ได้ทำงาน (เช่นชนลิมิตของ free plan)
  // ถ้าไม่โยน error ตรงนี้ UI จะขึ้นว่า "สำเร็จ 0 โปรไฟล์" ซึ่งชวนเข้าใจผิด
  if (!items.length) {
    throw new Error(`${actorId} ไม่คืนโปรไฟล์เลย: ${finished.statusMessage ?? 'ไม่มีข้อความจาก actor'}`)
  }
  return items as Record<string, unknown>[]
}

async function scrapeLinkedIn(keywords: string[], limit: number): Promise<ScrapedProfile[]> {
  const items = await runActor('harvestapi/linkedin-profile-search', {
    profileScraperMode: 'Full',
    searchQuery: keywords.join(' '),
    locations: ['Thailand'],
    maxItems: limit,
  })
  return items
    .filter((item) => item.linkedinUrl)
    .map((item) => ({ source: 'linkedin' as const, source_url: String(item.linkedinUrl), payload: item, is_fixture: false }))
}

async function scrapeFacebookGroup(limit: number): Promise<ScrapedProfile[]> {
  // keyword search ของ actor นี้ใช้ไม่ได้ถ้าไม่ล็อกอิน — ดึง feed ตามเวลาแล้วกรองเองแทน
  const items = await runActor('apify/facebook-groups-scraper', {
    startUrls: [{ url: FB_GROUP_URL }],
    resultsLimit: limit * 3,
    viewOption: 'CHRONOLOGICAL',
    onlyPostsNewerThan: '90 days',
  })
  // actor คืน error เป็น "item" ไม่ได้ throw — กลุ่มปิดหรือว่างจะได้ error: 'no_items'
  const failures = items.filter((item) => item.error)
  if (failures.length === items.length) {
    throw new Error(
      `อ่านกลุ่ม ${FB_GROUP_URL} ไม่ได้: ${failures[0].errorDescription ?? failures[0].error} ` +
        '(actor นี้อ่านได้เฉพาะกลุ่มสาธารณะ ตั้ง FB_GROUP_URL เป็นกลุ่มที่เปิดดูได้โดยไม่ล็อกอิน)',
    )
  }

  return items
    .filter((item) => item.url && !item.error && !HIRING_POST.test(String(item.text ?? '')))
    .slice(0, limit)
    .map((item) => ({ source: 'facebook' as const, source_url: String(item.url), payload: item, is_fixture: false }))
}

/**
 * JobBKK: robots.txt ห้าม /resumes/ และหน้าเรซูเม่ซ่อนชื่อ/เบอร์ไว้หลัง login
 * จึงต้องเปิดด้วย JOBBKK_LIVE=true เท่านั้น ค่า default ใช้ fixture
 */
async function scrapeJobBkk(keywords: string[], limit: number): Promise<ScrapedProfile[]> {
  // ช่องค้นหาของ JobBKK จับคำตรงตัว วลีอย่าง "n8n developer" จึงได้ 0 ผล
  // ต้องยิงเป็นคำเดี่ยวทีละคำแล้วสะสมผลจนครบ
  const terms = [...new Set(keywords.flatMap((k) => k.split(/\s+/)))]
    .filter((w) => w.length > 2)
    .slice(0, 5)

  const out: ScrapedProfile[] = []
  const seen = new Set<string>()

  for (const term of terms) {
    if (out.length >= limit) break
    const res = await fetch(`https://www.jobbkk.com/resumes/lists?keyword=${encodeURIComponent(term)}`, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; recruiting-pipeline/1.0)' },
    })
    if (!res.ok) throw new Error(`JobBKK ตอบกลับ HTTP ${res.status}`)
    const $ = cheerio.load(await res.text())

    $('a.hover-detail-user.clickShowDetail').each((_, el) => {
      const $a = $(el)
      const $detail = $a.find('.applying-detail')
      const url = String($a.attr('href') ?? '').trim()
      if (!$detail.length || !url || seen.has(url) || out.length >= limit) return // การ์ดหนึ่งใบมี <a> สองอัน อันที่เป็นรูปไม่มี detail
      seen.add(url)

      const fields: Record<string, string> = {}
      $detail.find('p').each((_, p) => {
        const $p = $(p)
        const label = $p.find('span').first().text().trim().replace(/\s*:$/, '')
        if (label) fields[label] = $p.clone().children('span').remove().end().text().trim()
      })

      out.push({
        source: 'jobbkk',
        is_fixture: false,
        source_url: url,
        payload: {
          resumeId: $a.attr('data-id'),
          matchedKeyword: term,
          headline: $detail.find('p.position-head').text().trim(),
          occupation: fields['สาขาอาชีพ'],
          age: fields['อายุ(ปี)'],
          yearsExperience: fields['ประสบการณ์(ปี)'],
          salaryRange: fields['เงินเดือน (บาท)'],
          desiredLocation: fields['พื้นที่ต้องการทำงาน'],
          contactLocked: true,
        },
      })
    })
  }

  return out
}
