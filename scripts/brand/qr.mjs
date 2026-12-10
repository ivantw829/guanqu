// 產生介紹頁「用手機掃描」的 QR code：public/about/qr.svg
//   npm run qr
// 指向介紹頁的下載段落（而不是直接指向 APK），iPhone 掃到也看得到「加到主畫面」的說明。
import { writeFileSync } from 'node:fs';
import QRCode from 'qrcode';

const TARGET = 'https://cop.asdtw.org/about/#download';
const out = new URL('../../public/about/qr.svg', import.meta.url);

const svg = await QRCode.toString(TARGET, {
  type: 'svg',
  errorCorrectionLevel: 'M',
  margin: 2,
  color: { dark: '#3a3a3cff', light: '#ffffffff' },
});
writeFileSync(out, svg);
console.log(`已產生 public/about/qr.svg → ${TARGET}`);
