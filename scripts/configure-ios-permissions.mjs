import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const plistPath = resolve('ios/App/App/Info.plist');
let plist = readFileSync(plistPath, 'utf8');
const entries = [
  ['NSMicrophoneUsageDescription', 'Lingivo uses the microphone for speaking practice and speech recognition.'],
  ['NSSpeechRecognitionUsageDescription', 'Lingivo uses speech recognition to turn spoken English practice into text.'],
];
for (const [key, value] of entries) {
  if (plist.includes(`<key>${key}</key>`)) continue;
  const closingDict = plist.lastIndexOf('</dict>');
  if (closingDict < 0) throw new Error('The generated iOS Info.plist has no closing dict element.');
  const escaped = value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const entry = `  <key>${key}</key>\n  <string>${escaped}</string>\n`;
  plist = plist.slice(0, closingDict) + entry + plist.slice(closingDict);
}
writeFileSync(plistPath, plist);
console.log('Configured microphone and speech-recognition privacy descriptions.');
