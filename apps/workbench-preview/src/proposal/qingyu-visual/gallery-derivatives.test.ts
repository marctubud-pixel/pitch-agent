import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { VisualImageGallery, type GalleryImage } from './VisualImageGallery';

const image = (src: string, fields: Partial<GalleryImage> = {}) => ({ src, title: src, alt: src, ...fields });
function gallery(mains: GalleryImage[], extras: GalleryImage[]) {
  const direction = { id: 'a', name: '示例', references: [], mains, extensions: extras, mockups: extras };
  return renderToStaticMarkup(createElement(VisualImageGallery, {
    directions: [direction], currentId: 'a', onDirectionChange: () => {}, hideEmptySlots: true,
  }));
}

test('历史单主稿的多张延展和样机均可逐张翻看', () => {
  const html = gallery([image('main')], [image('first'), image('second')]);
  expect(html).toContain('延展图下一张');
  expect(html).toContain('样机下一张');
});

test('按原图摘要和稿号配对，切到未交回的主稿不展示别稿的衍生物', () => {
  const main = image('active', { candidate: 2, sha256: 'new' });
  for (const other of [{ sourceSha256: 'old', candidate: 2 }, { candidate: 1 }]) {
    expect(gallery([main], [image('unrelated', other)])).not.toContain('unrelated');
  }
  const mapped = gallery([main], [image('other', { candidate: 1 }),
    image('match1', { sourceSha256: 'new' }), image('match2', { sourceSha256: 'new' })]);
  expect(mapped).toContain('match1');
  expect(mapped).not.toContain('src="other"');
  expect(mapped).toContain('延展图下一张');
  expect(gallery([main], [image('matching-id', { candidate: 2 })])).toContain('matching-id');
});

test('无显式关联的旧多稿按既有顺序展示，不把下一稿的延展当成当前稿的第二张', () => {
  const html = gallery([image('a'), image('b')], [image('a1'), image('b1')]);
  expect(html).toContain('src="a1"');
  expect(html).not.toContain('src="b1"');
  expect(html).not.toContain('延展图下一张');
});
