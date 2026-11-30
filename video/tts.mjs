// Generates voiceover mp3 files with Deepgram TTS. Reads DEEPGRAM_API_KEY from ../.env.local (never printed).
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
process.loadEnvFile('../.env.local');
const key = process.env.DEEPGRAM_API_KEY;
if (!key) throw new Error('DEEPGRAM_API_KEY missing in ../.env.local');
const VOICES = { narrator: 'aura-2-thalia-en', desk: 'aura-2-apollo-en' };
const lines = JSON.parse(fs.readFileSync('public/narration.json', 'utf8'));
fs.mkdirSync('public/audio', { recursive: true });
const durations = {};
for (const line of lines) {
  const file = `public/audio/${line.id}.mp3`;
  if (process.argv.includes('--force') || !fs.existsSync(file)) {
    let audio;
    for (let attempt = 1; attempt <= 4 && !audio; attempt++) {
      try {
        const r = await fetch(`https://api.deepgram.com/v1/speak?model=${VOICES[line.voice]}&encoding=mp3`, {
          method: 'POST', headers: { Authorization: `Token ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ text: line.text }), signal: AbortSignal.timeout(30000)
        });
        if (!r.ok) throw new Error(`Deepgram ${r.status} for "${line.id}": ${(await r.text()).slice(0, 200)}`);
        audio = Buffer.from(await r.arrayBuffer());
      } catch (error) {
        if (/Deepgram 4/.test(error.message) || attempt === 4) throw error;
        console.log(`retry ${attempt} for ${line.id}`);
        await new Promise(r => setTimeout(r, 1500 * attempt));
      }
    }
    fs.writeFileSync(file, audio);
  }
  durations[line.id] = Number(execFileSync('npx', ['remotion', 'ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim().split('\n').pop());
  console.log(line.id.padEnd(8), durations[line.id].toFixed(2) + 's');
}
fs.writeFileSync('public/audio/durations.json', JSON.stringify(durations, null, 1));
