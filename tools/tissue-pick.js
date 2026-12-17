// commons3.js 가 찾은 후보에서 고른 조직 사진을 받아 <저장소>/img/t-*.jpg 로 줄여 넣고, 앱에 붙일 목록(tissue-used.json)을 쓴다. ffmpeg 필요.
// 사용: node tissue-pick.js <tissue.json 이 있는 폴더>
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const UA = { 'User-Agent': 'MedicalWordbookStudyPage/1.0 (educational static page; generic client)' }, dir = process.argv[2], img = path.join(__dirname, '..', 'img');
const PICK = JSON.parse(fs.readFileSync(path.join(__dirname, 'choice3.json'), 'utf8')), all = JSON.parse(fs.readFileSync(path.join(dir, 'tissue.json'), 'utf8')), used = {};
(async () => { for (const [k, i] of Object.entries(PICK)) { const r = all[k] && all[k][i]; if (!r) { console.log('NO', k); continue; }
  const to = path.join(img, `t-${k}.jpg`), raw = path.join(dir, 'raw-' + k);
  if (!fs.existsSync(to)) { await new Promise(r => setTimeout(r, 2500));
    const u = r.w > 1280 ? r.thumb.replace(/\/\d+px-/, '/1280px-') : r.url, q = await fetch(u, { headers: UA }); if (!q.ok) { console.log('HTTP', q.status, k, u); continue; }
    fs.writeFileSync(raw, Buffer.from(await q.arrayBuffer())); execFileSync(process.env.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-vf', "scale='min(960,iw)':-2", '-q:v', '5', '-frames:v', '1', to]); }
  used[k] = [r.by || '작성자 표기 없음', r.lic, r.page, r.title.slice(5), r.desc]; }
  fs.writeFileSync(path.join(__dirname, 'tissue-used.json'), JSON.stringify(used, null, 1)); console.log(Object.keys(used).length); })();
