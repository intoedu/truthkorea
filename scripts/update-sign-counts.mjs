// 서명운동 참가 인원을 구글 설문 응답 수로 맞춥니다. GitHub Actions(.github/workflows/update-feeds.yml)가 매시간 실행합니다.
// data/sign-sources.json의 각 서명운동에 csv 주소가 있으면, 그 주소(응답 시트의 '숫자' 탭을 웹에 CSV로 게시한 것)의
// 첫 칸 숫자를 읽어 stats 파일(count, as_of)을 고칩니다. 주소가 비어 있거나 읽지 못하면 그 파일은 그대로 둡니다.
// 응답 시트 전체를 게시하면 개인정보가 공개되므로, 숫자 한 칸만 있는 탭을 게시해야 합니다(README 참고).
import { readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const UA = 'Mozilla/5.0 (compatible; TruthKoreaSignCount/1.0; +https://truthkorea.net/)';
const MAX = 50_000_000;

function kstDate(d = new Date()) {
  return new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}
const okUrl = (u) => /^https:\/\/docs\.google\.com\/spreadsheets\/d\/e\/[\w-]+\/pub\?[^\s]*output=csv/.test(u);

const sources = JSON.parse(await readFile(new URL('data/sign-sources.json', ROOT), 'utf8'));
let changed = 0;
for (const [key, src] of Object.entries(sources)) {
  if (!src || typeof src !== 'object' || !src.csv) continue;
  if (!okUrl(src.csv)) { console.warn(`${key}: csv 주소 모양이 맞지 않아 건너뜁니다(구글 시트 '웹에 게시' CSV 주소만 받습니다).`); continue; }
  try {
    const res = await fetch(src.csv, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = (await res.text()).trim();
    // CSV 첫 칸: "7,891"처럼 따옴표로 싸인 칸(천 단위 쉼표)도 읽습니다
    const line = text.split(/\r?\n/)[0];
    const m = line.match(/^\s*"([^"]*)"/) || line.match(/^([^,]*)/);
    const first = (m ? m[1] : '').replace(/[\s,명]/g, '');
    const n = Number(first);
    if (!Number.isInteger(n) || n < 0 || n > MAX) throw new Error('첫 칸이 숫자가 아닙니다: ' + first.slice(0, 20));
    const file = new URL(src.stats, ROOT);
    const prev = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
    if (prev.count === n) { console.log(`${key}: ${n}명 (바뀐 것 없음)`); continue; }
    const next = { ...prev, count: n, as_of: kstDate() };
    await writeFile(file, JSON.stringify(next, null, 2) + '\n');
    console.log(`${key}: ${prev.count ?? '-'} → ${n}명`);
    changed++;
  } catch (e) {
    console.warn(`${key}: 읽지 못해 그대로 둡니다 (${e.message})`);
  }
}
console.log(changed ? `${changed}곳 숫자를 고쳤습니다.` : '고친 숫자가 없습니다.');
