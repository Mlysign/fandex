// Put music and a few quiet sounds under a rendered video. The picture is copied, never encoded again.
// Usage, from docs/release-plan:
//   node assets-src/video/render-video.mjs assets-src/video/portrait.html 1080 1920 assets/video/portrait-sounds.json sounds
//   node assets-src/video/add-sound.mjs assets/video/fandex-portrait.mp4 assets/video/portrait-sounds.json <music file> <start s> <music gain> <out.mp4>
// The sounds are made here by ffmpeg, so they carry no licence: a pop per icon, a soft rush as the phone
// comes and goes, a click per tap. The music is a file somebody else made: see MUSIC.md for what is in use.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

// A seventh argument is a voice track, laid in from the first frame at its own level (the trailer has one).
const [video, json, music, start = '0', gain = '1', out, voice] = process.argv.slice(2);
const { total, sounds = [] } = JSON.parse(fs.readFileSync(json, 'utf8'));

// One ffmpeg source per kind of sound. Each is short and dies away by itself.
// An icon gets a soft tick: one fixed, high note that is gone at once. A note that slides in pitch
// (the first try) reads as a cartoon blip, which Nils did not want (2026-12-06).
const source = (s) => {
  if (s.kind === 'pop') return `aevalsrc='0.07*sin(2*PI*1320*t)*exp(-48*t)+0.035*sin(2*PI*2640*t)*exp(-75*t)':d=0.14:s=48000`;
  if (s.kind === 'tap') return `aevalsrc='0.34*sin(2*PI*170*t)*exp(-55*t)+0.10*sin(2*PI*1500*t)*exp(-130*t)':d=0.14:s=48000`;
  return 'anoisesrc=color=pink:d=0.6:r=48000:a=0.5';
};
// The rush is noise shaped by a rise and fall; brighter coming in than going out.
const shape = (s) => s.kind === 'in' ? `highpass=f=500,lowpass=f=3200,volume='0.30*pow(sin(PI*t/0.6),2)':eval=frame,`
  : s.kind === 'out' ? `highpass=f=250,lowpass=f=1500,volume='0.26*pow(sin(PI*t/0.6),2)':eval=frame,` : '';

const args = ['-v', 'error', '-y', '-i', video, '-ss', start, '-i', music];
for (const s of sounds) args.push('-f', 'lavfi', '-i', source(s));
const parts = [`[1:a]atrim=0:${total},asetpts=PTS-STARTPTS,volume=${gain},afade=t=in:d=0.5,afade=t=out:st=${(total - 2.2).toFixed(2)}:d=2.2,aformat=sample_rates=48000:channel_layouts=stereo[m]`];
sounds.forEach((s, i) => parts.push(`[${i + 2}:a]${shape(s)}aformat=sample_rates=48000:channel_layouts=stereo,adelay=${Math.round(s.t * 1000)}:all=1[s${i}]`));
if (voice) { args.push('-i', voice); parts.push(`[${sounds.length + 2}:a]aformat=sample_rates=48000:channel_layouts=stereo[v]`); }
parts.push(`[m]${sounds.map((_, i) => `[s${i}]`).join('')}${voice ? '[v]' : ''}amix=inputs=${sounds.length + 1 + (voice ? 1 : 0)}:normalize=0:duration=first,alimiter=limit=0.89[a]`);
args.push('-filter_complex', parts.join(';'), '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(total), '-movflags', '+faststart', out);
const r = spawnSync('ffmpeg', args, { stdio: 'inherit' });
console.log(r.status === 0 ? `wrote ${out}` : 'ffmpeg failed');
