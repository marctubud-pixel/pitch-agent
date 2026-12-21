import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { buildTeamDeck, slideFraming } from './creative-team-deck.mjs';

const { unzipSync, strFromU8 } = createRequire(new URL('../../apps/workbench-preview/package.json', import.meta.url))('fflate');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const data = {
  key: 'B', brand: '晴涧', product: '山泉', theme: '沿途清凉',
  slides: ['沿途清凉', '走出楼宇的一刻', '清爽的第一口', '山涧从瓶里流出', '每个水滴都是一座山', '走进街角', '把一条山涧带回去'].map((title, i) => ({
    title, body: i === 3 ? '清亮的溪水越过岩石。瓶口流出的弧线，刚好接住了远处的山。' : '从沿街树荫走向午后的山谷。',
    notes: '讲述第' + (i + 1) + '个场景，注意水珠与群山的位置。',
  })),
};

test('one creative direction yields seven ordered previews and editable slides with their own notes and original artwork', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nightflight-team-deck-'));
  try {
    const poster = join(dir, 'poster.png');
    await writeFile(poster, png);
    const {pptx, previews} = await buildTeamDeck({ ...data, poster, dir,
      background:{path:poster, rect:[1/6,0,2/3,1]}, photos:{scene:poster, product:poster},
    });
    assert.ok(isAbsolute(pptx));
    assert.equal(previews.length, 7);
    assert.equal(new Set(previews).size, 7);
    const files = unzipSync(await readFile(pptx));
    assert.equal(Object.keys(files).filter(f=>/^ppt\/slides\/slide\d+\.xml$/.test(f)).length, 7);
    for (const [index, row] of data.slides.entries()) {
      const image = await readFile(previews[index]);
      assert.ok(isAbsolute(previews[index]));
      assert.equal(image.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
      assert.equal(image.readUInt32BE(16) / image.readUInt32BE(20), 16/9);
      const slide = strFromU8(files['ppt/slides/slide' + (index+1) + '.xml']);
      const notes = strFromU8(files['ppt/notesSlides/notesSlide' + (index+1) + '.xml']);
      const words = [...slide.matchAll(/<a:t>([^<]+)<\/a:t>/g)].map(match=>match[1]).join('');
      assert.ok(words.includes(row.title));
      assert.ok(words.includes(row.body));
      assert.ok(!words.includes(row.notes));
      assert.ok(notes.includes(row.notes));
      assert.doesNotMatch(words, /主推|备选|评审|内部/);
    }
    for (const [,part] of strFromU8(files['[Content_Types].xml']).matchAll(/<Override PartName="\/([^"]+)"/g)) {
      assert.ok(files[part], '不存在的包成员 '+part);
    }
    assert.equal((strFromU8(files['ppt/slides/slide6.xml']).match(/<p:pic>/g)||[]).length, 2);
    assert.ok(Object.entries(files).some(([f,b]) => f.startsWith('ppt/media/') && Buffer.from(b).equals(png)));
    assert.match(strFromU8(files['ppt/slides/slide4.xml']), /<p:pic>/);
    assert.doesNotMatch(strFromU8(files['ppt/slides/slide4.xml']), /<a:srcRect [lrbt]=/);
  } finally { await rm(dir, { recursive:true, force:true }); }
});

test('画面特写沿用选定焦点，文案指明边角时优先保留相应画面边缘',()=>{
 const pages=Array.from({length:20},()=>({title:'',body:''}));
 assert.equal(slideFraming(pages,.1).detail,.1);
 pages[10].body='上沿露出一角';
 pages[12].title='注意右下角';
 pages[13].body='请核对品牌字与品名';
 assert.deepEqual(slideFraming(pages,.6),{intro:0,detail:1,identity:true});
 pages[12].body='从左上角到右下角';
 assert.equal(slideFraming(pages,.5).detail,.5);
});

import {extensionCopy,extensionGuide,extensionFrames,checkExtension} from './creative-team-deck.mjs';

test('scale labels, native trims and spoken copy share a frame contract',()=>{
  for (const f of extensionFrames){
    const [a,b]=f.ratio.split('∶').map(Number);
    assert.equal(f.w*b,f.h*a);
    assert.ok(extensionGuide.includes(f.ratio));
  }
  const draft={title:'画面延展',body:'竖屏版和方形图文版',notes:'图文采用一比一。原图上的方形手帕保持完整。'};
  assert.throws(()=>checkExtension(draft),/17/);
  const out=extensionCopy(draft);
  assert.equal(out.body,'竖屏版和4∶5图文版');
  assert.equal(out.notes,'图文采用4∶5。原图上的方形手帕保持完整。');
  assert.equal(draft.body,'竖屏版和方形图文版');
  assert.doesNotThrow(()=>checkExtension(out));
  assert.deepEqual(extensionCopy(out),out);
  assert.throws(()=>checkExtension({...out,notes:'图文版采用9∶16'}),/17/);
  assert.doesNotThrow(()=>checkExtension({...out,body:'竖屏版为9∶16，图文版为4∶5'}));
});
