// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { importLocaleFiles } from '../importFiles';

function file(name: string, content: unknown): File {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  const result = new File([text], name);
  result.text = async () => text;
  return result;
}

describe('importLocaleFiles', () => {
  it('merges files of different formats by key', async () => {
    const result = await importLocaleFiles([
      file('en.json', { hello: 'Hello', bye: 'Bye' }),
      file('my.yaml', 'hello: မင်္ဂလာပါ\n'),
      file('app_th.arb', { '@@locale': 'th', hello: 'สวัสดี', '@hello': { description: 'Greeting' } }),
    ]);
    if (result.kind !== 'ok') throw new Error('expected items');
    expect(result.languages).toEqual(['en', 'my', 'th']);
    expect(result.items.find(i => i.key === 'hello')).toMatchObject({
      en: 'Hello',
      my: 'မင်္ဂလာပါ',
      th: 'สวัสดี',
      description: 'Greeting',
    });
    expect(result.project).toBeUndefined();
  });

  it('returns project details when a project file comes first', async () => {
    const project = {
      format: 'jsonlink',
      version: '1.0.0',
      name: 'Shop',
      languages: ['en'],
      items: [{ key: 'a', en: 'A' }],
    };
    const result = await importLocaleFiles([file('shop.jsonlink', project), file('my.json', { a: 'အေ' })]);
    if (result.kind !== 'ok') throw new Error('expected items');
    expect(result.project?.name).toBe('Shop');
    expect(result.items).toEqual([expect.objectContaining({ key: 'a', en: 'A', my: 'အေ' })]);
  });

  it('names the file that could not be parsed', async () => {
    await expect(importLocaleFiles([file('en.yml', 'a: "open')])).rejects.toThrow(/en\.yml/);
  });
});
