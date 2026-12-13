import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const out = resolve('releases/Breaktide-0.2.0-Gameplay.mp4')
const dir = resolve('output/footage')
const sections = [
  ['harbor', '雾港船坞 · 干员、战备与撤离全程'],
  ['squad', '雾港船坞 · 三人 AI 小队、触控摇杆与指挥'],
  ['control', '临海枢纽 · 16 对 16 据点争夺'],
  ['breakthrough', '临海枢纽 · 32 对 32 分区攻防与触控界面'],
]
const args = ['-hide_banner', '-v', 'error', '-y']
const filters = []
const chapters = [';FFMETADATA1', 'title=逆潮行动 · 离线实机演示', 'artist=BREAKTIDE']
const probe = (path, fields) =>
  JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_entries', fields, '-of', 'json', path], { encoding: 'utf8' })
  )
const sec = (n) => n.toFixed(6)
let frames = 0
for (const [i, [key, title]] of sections.entries()) {
  const path = resolve(dir, key)
  const info = JSON.parse(await readFile(path + '.json', 'utf8'))
  if (info.name !== key || info.errors.length || !Number.isFinite(info.offset) || !(info.duration > 0))
    throw Error('Bad capture ' + key)
  const media = probe(path + '.webm', 'format=duration')
  const clock = +media.format.duration
  const count = Math.round(info.duration * 30)
  const t = count / 30
  // The screen recorder emits fixed-rate frames. Align the clip with the
  // measured page clock and the AudioContext's independent start time.
  if (Math.abs(clock - t) > 0.1 * t) throw Error('Video timing mismatch for ' + key)
  const samples = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', path + '-mix.webm', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'],
    { maxBuffer: 32 * 1024 * 1024 }
  )
  if (Math.abs(samples.length / 16000 - info.duration + info.offset / 1000) > 0.55)
    throw Error('Audio timing mismatch for ' + key)
  args.push('-i', path + '.webm', '-i', path + '-mix.webm')
  filters.push(
    `[${2 * i}:v]setpts=(PTS-STARTPTS)*${sec(t / clock)},fps=30,tpad=stop_mode=clone:stop_duration=0.15,trim=end_frame=${count},setpts=N/(30*TB),setsar=1,format=yuv420p,fade=in:st=0:d=0.16,fade=out:st=${sec(t - 0.2)}:d=0.19[v${i}]`
  )
  const sync =
    info.offset >= 0
      ? `adelay=${info.offset}:all=1`
      : `atrim=start=${sec(-info.offset / 1000)},asetpts=PTS-STARTPTS`
  filters.push(
    `[${2 * i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,asetpts=N/SR/TB,${sync},volume=7dB,apad,atrim=duration=${sec(t)},afade=in:st=0:d=0.1,afade=out:st=${sec(t - 0.3)}:d=0.27[a${i}]`
  )
  chapters.push('[CHAPTER]', 'TIMEBASE=1/30', 'START=' + frames, 'END=' + (frames + count), 'title=' + title)
  frames += count
  console.log(key, 'capture seconds', clock, 'page seconds', t.toFixed(2), 'audio delay ms', info.offset)
}
const metadata = resolve(dir, 'sections.ffmetadata')
await writeFile(metadata, chapters.join('\n') + '\n')
await mkdir('releases', { recursive: true })
const count = sections.length
filters.push(sections.map((_, i) => `[v${i}][a${i}]`).join('') + `concat=n=${count}:v=1:a=1[v][a]`)
args.push(
  '-f',
  'ffmetadata',
  '-i',
  metadata,
  '-filter_complex',
  filters.join(';'),
  '-map',
  '[v]',
  '-map',
  '[a]',
  '-map_metadata',
  String(2 * count),
  '-map_chapters',
  String(2 * count),
  '-c:v',
  'libx264',
  '-preset',
  'medium',
  '-threads',
  '4',
  '-crf',
  '19',
  '-pix_fmt',
  'yuv420p',
  '-c:a',
  'aac',
  '-b:a',
  '160k',
  '-movflags',
  '+faststart',
  out
)
execFileSync('ffmpeg', args, { stdio: 'inherit' })
const result = probe(
  out,
  'format=duration,size:stream=codec_type,codec_name,width,height,duration,nb_frames:chapter=start_time,end_time:chapter_tags=title'
)
const v = result.streams.find((s) => s.codec_type === 'video')
const a = result.streams.find((s) => s.codec_type === 'audio')
if (+v.nb_frames !== frames || result.chapters.length !== count || Math.abs(+v.duration - +a.duration) > 0.04)
  throw Error('Mux validation failed')
execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', out, '-f', 'null', '-'], { stdio: 'inherit' })
console.log(JSON.stringify(result, null, 2))
