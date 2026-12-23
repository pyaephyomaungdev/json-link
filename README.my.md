<div align="center">
  <img src="public/icon-512.svg" width="84" height="84" alt="JSON Link Logo" />
  <h1>JSON Link</h1>
  <p><strong>App ကို မပျက်စေဘဲ ဘာသာပြန်ပါ။</strong></p>
  <p><a href="https://json-link.pages.dev/">Live app</a> · <a href="README.md">English</a></p>
</div>

JSON Link က app တွေရဲ့ ဘာသာပြန် file တွေကို browser ထဲမှာ spreadsheet ပုံစံနဲ့ ပြင်နိုင်တဲ့ open-source tool ပါ။ JSON, Flutter ARB, Android XML, iOS `.strings`, YAML, XLIFF, PO, Excel နဲ့ CSV ကို ဖွင့်နိုင်ပါတယ်။ `{count}` နဲ့ `%1$s` လို placeholder တွေကို chip အဖြစ် ပြထားလို့ ဘာသာပြန်ရင်း မှားဖျက်မိတာ နည်းပါတယ်။

![JSON Link spreadsheet](public/update-web.png)

## စသုံးရန်

**1. Web app**

[json-link.pages.dev](https://json-link.pages.dev/) ကို ဖွင့်ပြီး locale file တွေကို ဆွဲထည့်ပါ။ File တွေကို browser ထဲမှာပဲ ဖတ်ပါတယ်။

**2. Vite project ထဲမှာ သုံးရန်**

```bash
npx create-jsonlink
```

Dev server ကို run ပြီး `http://localhost:5173/__jsonlink` ကို ဖွင့်ပါ။ `Cmd+S` သို့မဟုတ် `Ctrl+S` နှိပ်ရင် `src/locales/` ထဲက file တွေကို တိုက်ရိုက် သိမ်းပေးပါတယ်။

**3. AI assistant နဲ့ သုံးရန် (MCP)**

Cursor သို့မဟုတ် Claude Desktop ရဲ့ MCP config ထဲမှာ ထည့်ပါ။

```json
{
  "mcpServers": {
    "json-link": {
      "command": "npx",
      "args": ["-y", "@jsonlink/mcp"]
    }
  }
}
```

## မြန်မာစာအတွက်

- Zawgyi နဲ့ ရေးထားတဲ့ စာကို အလိုအလျောက် ရှာပြပြီး Unicode ကို ပြောင်းပေးပါတယ်။ Unicode ကနေ Zawgyi ကိုလည်း ပြောင်းနိုင်ပါတယ်။
- `npx jsonlink lint` နဲ့ ကျန်နေတဲ့ ဘာသာပြန်၊ ပျောက်နေတဲ့ placeholder နဲ့ Zawgyi စာတွေကို CI မှာ စစ်နိုင်ပါတယ်။
- မြန်မာ font ကို app ထဲမှာ ထည့်ထားပြီးသားပါ။

## တခြား လုပ်နိုင်တာတွေ

- GitHub repo ကနေ file တွေ ယူပြီး ပြင်ထားတာကို Pull Request အဖြစ် ပြန်တင်ခြင်း
- လူအများ တစ်ပြိုင်တည်း ပြင်ခြင်း (WebRTC)
- ကိုယ်ပိုင် API key နဲ့ AI ဘာသာပြန်ခြင်း၊ local Ollama သုံးခြင်း
- Password နဲ့ encrypt လုပ်ပြီး link သို့မဟုတ် `.jsonlink` file အဖြစ် မျှဝေခြင်း

## ပါဝင်ကူညီရန်

Bug တွေ့ရင် ဒါမှမဟုတ် အကြံပေးချင်ရင် [issue](https://github.com/pyaephyomaungdev/json-link/issues) ဖွင့်ပါ။ မြန်မာလို ရေးလို့ ရပါတယ်။ Code ပြင်ချင်ရင် [CONTRIBUTING.md](CONTRIBUTING.md) ကို ဖတ်ပါ။ Security ပြဿနာကိုတော့ issue မဖွင့်ဘဲ [SECURITY.md](SECURITY.md) ထဲက အတိုင်း သီးသန့် ပို့ပေးပါ။

## License

[MIT](LICENSE)
