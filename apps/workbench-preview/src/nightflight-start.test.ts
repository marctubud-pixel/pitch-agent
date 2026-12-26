import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  convertBriefFile, defaultOutline, ModeScreen, StartScreen, type OutlineSelection,
} from '../nightflight/src/components/StartScreen';

const brief = '为新品做一张 KV 海报';
const txt = new File([brief], '需求.TXT');
const pdf = new File(['reference'], '规格.pdf');
function start(files: File[], outline = defaultOutline, local = true) {
  return renderToStaticMarkup(createElement(StartScreen, {
    local, initialBrief: brief, initialFiles: files, initialOutline: outline, projects: [], onSubmit() {},
  }));
}
function mode(text: string, files: File[], sprint: boolean, outline = defaultOutline, local = true) {
  return renderToStaticMarkup(createElement(ModeScreen, {
    brief: text, attachments: files, sprint, outline, local, busy: false,
    onStart() {}, onBack() {}, onSprintChange() {},
  }));
}

describe('将简报附件转入需求框', () => {
  it('在确认转换之前解释附件影响，转换后与直接输入同一份文字等效', async () => {
    const initial = start([txt, pdf]);
    expect(initial).toContain('保留附件');
    expect(initial).toContain('将 需求.TXT 转为需求文字');
    expect(initial).not.toContain('将 规格.pdf 转为需求文字');
    const result = await convertBriefFile('', [txt], 0);
    expect(result).toEqual({ brief, files: [] });
    expect(mode(result.brief, result.files, false)).toBe(mode(brief, [], false));
  });

  it('保留输入、Markdown 空白及其他附件的内容和顺序', async () => {
    const md = '  # 主视觉  \r\n\t细节 🟠\n';
    const files = [pdf, new File([md], '方案.Md'), txt];
    const result = await convertBriefFile('补充要求 ', files, 1);
    expect(result.brief).toBe('补充要求 \n\n' + md);
    expect(result.files).toHaveLength(2);
    expect(result.files[0]).toBe(pdf);
    expect(result.files[1]).toBe(txt);
    expect(mode(result.brief, result.files, true)).not.toContain('role="radiogroup"');
  });

  it.each([
    [new File([' \n\t'], '空白.txt'), '没有可用文字'],
    [new File([new Uint8Array([0xff, 0xfe])], '乱码.md'), 'UTF-8'],
    [new File(['KV\u0000'], '二进制.txt'), '非文本'],
    [new File(['甲'.repeat(63_998)], '超长.txt'), '64,000'],
    [pdf, 'TXT、MD'],
  ] as const)('拒绝无效文件并保留原附件 %#', async (file, message) => {
    const files = [txt, file];
    await expect(convertBriefFile('字', files, 1)).rejects.toThrow(message);
    expect(files).toHaveLength(2);
    expect(files[1]).toBe(file);
  });

  it('按服务端的字符上限接受正好 64,000 字的 UTF-8 文件', async () => {
    const text = '甲'.repeat(64_000);
    const result = await convertBriefFile('', [new File(['\ufeff', text], '上限.txt')], 0);
    expect(result.brief).toBe(text);
  });
});

describe('全自动交付内容', () => {
  it('新草稿默认生成三套，修改需求后按仍然适用的十稿选择展示', () => {
    expect(mode(brief, [], false)).toContain('生成三套提案');
    const edited = mode(brief + '，改成横版', [], true);
    expect(edited).toContain('生成 10 张');
    expect(edited).toContain('不含 PPT');
    expect(edited).not.toContain('生成三套提案');
  });

  const outlines: OutlineSelection[] = [
    { ...defaultOutline, kind: 'kv', classic: true },
    { ...defaultOutline, kind: 'kv', include: ['motion'] },
    { ...defaultOutline, kind: 'kv', singleTouchpoint: true },
    { ...defaultOutline, kind: 'packaging' },
  ];
  it.each(outlines)('单套、定制和包装在两屏都说明常规交付，隐藏原十稿选项 %#', outline => {
    expect(start([], outline)).toContain('一套常规提案');
    const html = mode(brief, [], true, outline);
    expect(html).toContain('一套常规提案');
    expect(html).not.toContain('role="radiogroup"');
    expect(html).not.toContain('生成 10 张');
  });

  it('混合简报沿用手动选择 KV 的规则，个人站不显示本地选择', () => {
    const mixed = '包装方案与海报';
    expect(mode(mixed, [], true)).not.toContain('role="radiogroup"');
    expect(mode(mixed, [], true, { ...defaultOutline, kind: 'kv' })).toContain('生成 10 张');
    expect(start([txt], defaultOutline, false)).not.toContain('10 张 KV');
    expect(mode(brief, [], true, defaultOutline, false)).not.toContain('10 张 KV');
  });
});
