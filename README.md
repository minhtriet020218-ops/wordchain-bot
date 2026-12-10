# Bot Nối Từ tiếng Anh cho Microsoft Teams

Bot làm **trọng tài** cho trò nối từ tiếng Anh trong group chat Teams: người chơi nối với nhau, bot kiểm tra từ, **hiện phiên âm và nghĩa tiếng Việt**, và tính điểm. Game chạy liên tục cả ngày, **16:00** bot tổng kết rồi mở game mới. Mọi tin nhắn của bot đều bằng tiếng Việt.

```
Bot:  🔤 Chữ mở đầu là T. Ai nhanh tay gõ một từ tiếng Anh bắt đầu bằng T nào!
An:   tiger
Bot:  ✅ An: tiger (+1) → chữ tiếp theo: R
      📖 tiger /ˈtaɪɡɚ/: (danh từ) con hổ
Bình: rabbits
Bot:  ✅ Bình: rabbits (+1) → chữ tiếp theo: S
      📖 rabbits /ˈræbəts/ (→ rabbit): (danh từ) con thỏ
Bình: snake
Bot:  ⏳ Bình vừa nối rồi, nhường người khác một lượt nhé! Chữ cần nối: S
Chi:  summer
Bot:  ✅ Chi: summer (+1) → chữ tiếp theo: R
      📖 summer /ˈsʌmɚ/: (danh từ) mùa hè

      ... cả ngày mọi người nối tiếp lúc nào rảnh ...

Bot:  🔔 16:00 rồi! Tổng kết ngày 09/12
      Chuỗi nối từ của game vừa rồi dài 57 từ.
      🥇 An: 24 điểm  🥈 Chi: 19 điểm  🥉 Bình: 14 điểm
      👑 Vô địch: An với 24 điểm!
      🎮 Game mới bắt đầu! Bảng điểm và các từ đã dùng đều được làm mới.
      🔤 Chữ mở đầu là B...
```

## Luật chơi

- **Không cần lệnh bắt đầu.** Bot vừa được thêm vào group là mở game ngay, đưa ra chữ cái mở đầu ngẫu nhiên.
- Ai cũng được nối, miễn là từ mới **bắt đầu bằng chữ cái cuối** của từ trước.
- Từ phải có trong từ điển tiếng Anh, dài ít nhất 3 chữ cái và chưa ai dùng trong game.
- Không được nối 2 lượt liên tiếp, phải nhường người khác một lượt.
- **Không giới hạn thời gian.** Mọi người nối lúc nào rảnh cũng được.
- Nối đúng thì bot hiện **phiên âm** (IPA, giọng Mỹ) và **nghĩa tiếng Việt** của từ đó. Từ dạng số nhiều hoặc chia động từ (rabbits, running, went...) được đưa về từ gốc để tra nghĩa.
- **16:00 mỗi ngày** game kết thúc: bot đăng bảng điểm tổng kết, làm mới điểm về 0, xoá danh sách từ đã dùng và mở game mới với chữ cái khác. Hôm nào không ai chơi thì bot không đăng gì, game giữ nguyên.

**Tính điểm:** mỗi từ nối đúng được **1 điểm**. Mỗi group có bảng điểm riêng.

| Lệnh | Tác dụng |
|---|---|
| `!diem` | Xem bảng điểm hôm nay và chữ đang cần nối |
| `!luat` | Xem luật |

Gõ có dấu cũng được (`!điểm`, `!luật`). Tin nhắn nhiều chữ như "khó quá" được coi là tán gẫu nên bot bỏ qua. Một từ không phải tiếng Anh như "haha" cũng bị bỏ qua.

---

## 1. Chơi thử ngay trên máy, chưa cần Teams

Cần cài [Node.js](https://nodejs.org) bản 20 trở lên. Mở terminal **trong thư mục `wordchain-bot`** (thư mục có file `package.json`) rồi chạy:

```bash
npm install
npm run play-local
```

> `npm install` là bắt buộc ở lần đầu. Nếu bỏ qua thì sẽ gặp lỗi `'tsx' is not recognized`.

Trong terminal gõ `Tên: nội dung` để giả làm nhiều người chơi:

```
> An: tiger
> Binh: rabbit
> An: !diem
> /16h
```

Gõ `/16h` để giả lập tới giờ tổng kết (đăng bảng điểm, mở game mới). Game và bảng điểm khi chơi thử chỉ giữ tạm, không ảnh hưởng dữ liệu thật trên Teams.

---

## 2. Đưa bot lên Teams

### Cần chuẩn bị

- Tài khoản Teams công ty/trường được phép **upload custom app**. Để kiểm tra, vào Teams → **Apps** → **Manage your apps**. Nếu thấy **Upload an app** là được. Nếu không thấy, bạn cần nhờ IT bật.
- Node.js 20+.
- Một máy bật trong lúc chơi để chạy bot (máy bạn cũng được). Muốn bot tự đăng bảng điểm lúc 16:00 thì máy phải bật lúc đó. Nếu lúc 16:00 máy tắt, bot sẽ đăng bù ngay khi bật lại.

### Các bước (dùng socket mode, không cần server hay URL công khai)

**Bước 1: Cài công cụ Teams CLI và đăng nhập**

```bash
npm install -g @microsoft/teams.cli
teams login
teams status
```

`teams status` phải báo `Sideloading: enabled`.

**Bước 2: Tạo app Teams cho bot** (chạy trong thư mục `wordchain-bot`)

```bash
teams app create --name "Noi Tu" --messaging-mode socket --env .env --color-icon icons/color.png --outline-icon icons/outline.png
```

Lệnh này tạo bot và ghi `CLIENT_ID`, `CLIENT_SECRET`, `TENANT_ID` vào file `.env`. **Không chia sẻ file `.env` cho ai.**

Lấy App ID của bot để dùng ở bước sau:

```bash
teams app list
```

**Bước 3: Cho bot đọc tin nhắn mà không cần @mention**

Nếu thiếu bước này, người chơi phải gõ `@Noi Tu apple` cho mỗi từ.

```bash
teams app rsc add <App-ID> ChatMessage.Read.Chat --type Application
teams app rsc add <App-ID> ChannelMessage.Read.Group --type Application
```

> ⚠️ Làm bước này **trước khi** thêm bot vào group. Quyền này chỉ có hiệu lực khi bot được thêm mới. Nếu đã thêm rồi thì gỡ bot ra khỏi group và thêm lại.

**Bước 4: Chạy bot**

```bash
npm install
npm start
```

Bot chạy được khi thấy dòng `Bot nối từ đã chạy (socket mode), từ điển 115,779 từ, tổng kết bảng điểm lúc 16:00 mỗi ngày`. Cửa sổ này cần mở suốt lúc chơi.

**Bước 5: Thêm bot vào group chat**

```bash
teams app get <App-ID> --install-link
```

Mở link đó, chọn **Add to a chat**, rồi chọn group chat. Bot sẽ gửi luật chơi và chữ mở đầu vào group, mọi người chơi được luôn.

---

## 3. Nếu socket mode không chạy được (chạy kiểu HTTP)

Socket mode của Teams đang ở dạng **preview** và có thể chưa mở cho mọi công ty. Nếu `npm start` báo lỗi kiểu `403 Socket mode is not enabled`, hãy chuyển sang HTTP:

1. Trong `.env`, đặt `SOCKET_MODE=false`.
2. Tạo URL công khai trỏ về máy bạn, ví dụ bằng [Dev Tunnels](https://learn.microsoft.com/azure/developer/dev-tunnels/get-started):
   ```bash
   devtunnel user login
   devtunnel host -p 3978 --allow-anonymous
   ```
   Lệnh này in ra một URL dạng `https://xxxx-3978.asse.devtunnels.ms`.
3. Trỏ bot tới URL đó:
   ```bash
   teams app update <App-ID> --messaging-mode http --endpoint https://xxxx-3978.asse.devtunnels.ms/api/messages
   ```
4. `npm start`.

Nếu muốn bot chạy 24/7 thì nên đưa lên server (Azure App Service, VPS...) và đặt `--endpoint` là `https://<server>/api/messages`.

---

## 4. Tuỳ chỉnh

Sửa trong file `.env` (xem mẫu ở `.env.example`), sau đó chạy lại `npm start`:

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `MIN_WORD_LENGTH` | 3 | Số chữ cái tối thiểu |
| `ALLOW_CONSECUTIVE` | false | Cho 1 người nối liên tiếp |
| `RESET_TIME` | 16:00 | Giờ tổng kết và làm mới bảng điểm mỗi ngày |
| `UTC_OFFSET` | +7 | Múi giờ (Việt Nam là +7) |
| `SCORES_FILE` | scores.json | File lưu bảng điểm |
| `GAMES_FILE` | games.json | File lưu game đang chơi |
| `DICTIONARY_LEVEL` | 70 | 10 = chỉ từ thông dụng, 70 = đầy đủ nhất |
| `EXTRA_WORDS` | | Thêm từ, cách nhau dấu phẩy: `covid,tiktok` |
| `SOCKET_MODE` | true | false = chạy kiểu HTTP |
| `PORT` | 3978 | Cổng khi chạy kiểu HTTP |

- **Đổi câu chữ của bot:** sửa `src/messages.ts`.
- **Đổi luật:** sửa `src/game.ts`.
- **Xoá hết điểm ngay:** tắt bot, xoá file `scores.json`, bật lại.
- **Làm lại game từ đầu ngay:** tắt bot, xoá file `games.json`, bật lại. Tin nhắn tiếp theo trong group sẽ mở game mới.

## 5. Cấu trúc code

```
src/
  index.ts       Kết nối với Teams (nhận tin nhắn, gửi trả lời)
  manager.ts     Quản lý game từng group, tự mở game, tổng kết và mở game mới lúc 16:00
  game-store.ts  Lưu game đang chơi ra file games.json
  game.ts        Luật chơi: kiểm tra từ, ván mới
  scores.ts      Bảng điểm theo ngày, lưu ra file scores.json
  translate.ts   Tra nghĩa tiếng Việt và phiên âm, đưa từ về dạng gốc (cats → cat)
  parse.ts       Phân loại tin nhắn: lệnh / một từ / tán gẫu
  messages.ts    Toàn bộ câu chữ tiếng Việt của bot
  dictionary.ts  Từ điển tiếng Anh để kiểm tra từ (~115.000 từ)
  config.ts      Đọc cấu hình từ .env
  play-local.ts  Chơi thử trong terminal
data/
  vi-dict.json   Nghĩa tiếng Việt (~80.000 từ) và phiên âm (~64.000 từ), 6,5 MB
scripts/
  build-vi-dict.mjs  Script tạo lại data/vi-dict.json (bình thường không cần chạy)
test/            Kiểm thử tự động (chạy: npm test)
icons/           Icon của app trên Teams
```

## 6. Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `'tsx' is not recognized` / `'tsc' is not recognized` | Chưa chạy `npm install` trong thư mục bot. Nếu đã chạy mà vẫn lỗi thì thử `npm install --include=dev`. |
| Bot chỉ trả lời khi được @mention | Chưa làm bước 3, hoặc đã thêm bot vào group trước bước 3: gỡ bot ra rồi thêm lại. Nếu vẫn vậy thì có thể IT đã tắt quyền này. Khi đó vẫn chơi được bằng cách gõ `@Noi Tu apple`. |
| Không thấy nút Upload an app / `Sideloading: disabled` | Công ty chặn custom app. Bạn cần nhờ IT bật "Upload custom apps" cho tài khoản. |
| `403 Socket mode is not enabled` | Chuyển sang chạy kiểu HTTP (mục 3). |
| 16:00 không thấy bảng điểm | Lúc đó bot không chạy, hoặc hôm đó không ai ghi điểm (bot không đăng bảng trống). Bot sẽ đăng bù khi bật lại. |
| Quên đang cần nối chữ gì | Gõ `!diem`, bot hiện cả chữ đang cần nối. |
| Từ đúng mà bot báo không có trong từ điển | Thêm từ vào `EXTRA_WORDS` trong `.env`. |
| Bot báo "chưa có nghĩa tiếng Việt" | Từ hiếm hoặc từ quá mới (VD selfie), từ điển Anh-Việt chưa có. Bot vẫn hiện phiên âm nếu có, và từ vẫn được tính điểm bình thường. |

## Ghi chú

- Game đang chơi và bảng điểm được lưu ra file `games.json` và `scores.json`, nên tắt bot bật lại vẫn chơi tiếp được. Hai file này không đưa lên GitHub. Chuyển bot sang máy khác thì chép cả 2 file theo nếu muốn giữ game và điểm.
- Trong chat riêng 1-1 với bot, bạn được tự nối liên tiếp để luyện tập.
- Từ điển tiếng Anh: bộ SCOWL của Kevin Atkinson (gói npm `wordlist-english`).
- Nghĩa tiếng Việt gộp từ 2 từ điển:
  - **Ưu tiên:** [en_vi_dic](https://github.com/mduccc/en_vn_dic) (Minh Duc, 2022, giấy phép MIT), nghĩa hiện đại (computer → máy tính, laptop → máy tính xách tay). Khoảng 94% từ thông dụng nhất được dịch bằng nguồn này.
  - **Dự phòng:** từ điển Anh-Việt của Free Vietnamese Dictionary Project (Hồ Ngọc Đức, qua gói npm `tratu`), dùng cho từ ít gặp mà nguồn trên không có.
- Phiên âm theo giọng Mỹ, ký hiệu giống từ điển Cambridge (VD computer /kəmˈpjuːtɚ/):
  - **Ưu tiên:** CMU Pronouncing Dictionary của đại học Carnegie Mellon (gói npm `cmu-pronouncing-dictionary`). Có phiên âm cho cả từ số nhiều, chia động từ và từ mới.
  - **Dự phòng:** phiên âm trong từ điển của Hồ Ngọc Đức (giọng Anh, đã đổi sang ký hiệu hiện nay), dùng cho từ hiếm.
