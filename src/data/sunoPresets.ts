export const LOCKED_BRAND_HEADER = '▌ MIX_NATTANONT // ZERO-DAY';
export const LOCKED_BRAND_FOOTER = 'MIX_NATTANONT // ZERO-DAY';

export const LOCKED_CONTACT_INFO = {
  address:
    'ร้านพิส(ข้างกสิกร) 477 หมู่ 1 ตำบลบรบือ อำเภอบรบือ จังหวัดมหาสารคาม 44130',
  phone: '081-5921229',
  line: 'miximage',
  facebook: 'MixNattanont',
  tiktok: '@miximage_art',
  youtube: '@mixnattanont',
  web: 'https://miximage.shop',
};

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface SunoStylePreset {
  label: string;
  prompt: string;
}

export const SUNO_STYLE_PRESETS: SunoStylePreset[] = [
  {
    label: 'Cyberpunk Trap',
    prompt:
      'dark cyberpunk trap, aggressive Thai male rap, heavy 808 sub bass, glitchy synths, industrial hi-hats, cinematic tension',
  },
  {
    label: 'Dreamy Synth Pop',
    prompt:
      'dreamy synth-pop, lush analog pads, airy female vocals, shimmering arpeggios, nostalgic midnight vibe, crisp snare',
  },
  {
    label: 'Midnight R&B',
    prompt:
      'smooth midnight R&B, soulful vocals, Rhodes electric piano, deep warm bassline, slow groove, intimate studio reverb',
  },
  {
    label: 'Lo-Fi Chillhop',
    prompt:
      'lo-fi chillhop, dusty vinyl crackle, jazzy guitar chords, soft boom bap drums, relaxed late-night atmosphere',
  },
  {
    label: 'Thai Rock Anthem',
    prompt:
      'modern Thai alternative rock, soaring emotional vocals, distorted crunch guitars, driving live drums, epic stadium chorus',
  },
  {
    label: 'Thai Acoustic Folk',
    prompt:
      'warm Thai acoustic indie folk, fingerpicked nylon guitar, heartfelt male vocal, soft cello strings, organic live feel',
  },
  {
    label: 'Hardstyle / Rave',
    prompt:
      'euphoric hardstyle EDM, distorted punchy kicks, supersaw lead synths, high energy festival drop, chopped vocal FX',
  },
];

export const QUICK_SECTION_TAGS = [
  '[Intro]',
  '[Verse 1]',
  '[Pre-Chorus]',
  '[Chorus]',
  '[Verse 2]',
  '[Bridge]',
  '[Drop]',
  '[Guitar Solo]',
  '[Final Chorus]',
  '[Outro]',
];

export const DEFAULT_SONG_TITLE = 'DIGITAL REVOLUTION';

export const DEFAULT_SUNO_STYLE =
  'dark cyberpunk trap, aggressive Thai male rap, heavy 808 sub bass, glitchy neon synths, cinematic tension, crisp modern mix';

export const DEFAULT_LYRICS = `[Verse 1]
มองดูงานฉัน แล้วนายก็เบ้ปาก
บอก *Artificial* ไม่มี Soul มันกาก
ตัดสินแค่เปลือก บอกว่า **Copy Paste** มา
โทษทีนะ Brother นี่มันยุคของ *Data*

นายยังติดอยู่ในกรอบ *Old School* style
แต่ฉันบินไปไกล on the **Cloud**, high mile
นิ้วฉันกด *Prompt* แต่สมองฉันสั่งการ
นี่คืองานศิลป์ ที่ผ่านการกลั่นกรองวิญญาณ

[Pre-Chorus]
โลกมันเปลี่ยนไว เกินกว่าจะยืนเฉย
ใครยังจมกับ *yesterday* ก็ได้แค่มองเลย
ฉันเอาความคิดดิบ มาแปลงเป็นภาพฝัน
เอาความเจ็บข้างใน มาผลักให้เสียงมันดัง

[Chorus]
*Digital Revolution* เสียงนี้ไม่มีวันตาย
ข้ามผ่านทุกขีดจำกัด **Zero-Day** ไม่เคยถอย
จากโค้ดสู่จังหวะ จากคำสู่คลื่นเสียง
นี่คือยุคใหม่ ที่เราเขียนตำนานเอง

[Verse 2]
บีโทเฟน ใช้ *Piano* — **พิกัสโซ** ใช้พู่กัน
ฉันใช้ระบบใหม่ สร้างสิ่งที่พวกนายฝัน
เครื่องมือมันเปลี่ยนไป แต่ศิลปะไม่ตาย
คนที่กลัวการเปลี่ยนแปลง คือคนที่ถูกทิ้งไว้

วิชั่นของฉันชัด เหมือน *4K Ultra HD*
สมองคือ **Hardware** หัวใจคือ *Software* ที่ดี
นายตามไม่ทัน ก็ไม่ใช่ปัญหาฉัน
*Future is now* Brother ป่ะไปนั่งดูฉันทำงาน

[Bridge]
ไม่ต้องรอใครอนุมัติ ไม่ต้องรอเวที
เปิดคลื่นความถี่ใหม่ ปล่อยให้เสียงมันวิ่งฟรี
ระหว่าง *Human* กับ **Machine** เชื่อมเป็นหนึ่งเดียว

[Final Chorus]
*Digital Revolution* เสียงนี้ไม่มีวันตาย
ข้ามผ่านทุกขีดจำกัด **Zero-Day** ไม่เคยถอย
ปลุกทุกความเงียบให้ดังก้องไปทั้งเมือง
*MIX_NATTANONT* — สร้างอนาคตด้วยมือเราเอง

[Outro]
[Fade out with glitch synth & deep 808]
System online... *Zero-Day* complete.`;
