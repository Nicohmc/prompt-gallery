# Prompt Gallery V1.3 美術館版
首頁是一座可以走進去的 3D 環形美術館：每個分類是一間展廳，每種風格是一幅畫。原本的圖鑑、收藏、比較、Prompt Studio、素材管理都保留。

## 美術館怎麼運作
- 展廳由 `data/styles.json` 自動產生：新增風格會多一幅畫，新增分類會多一間展廳，不用改程式。
- 操作：滾動、拖曳或 ↑↓ 走動；點畫靠近看；近看時 ←→、左右滑動或直接點隔壁的畫，會沿同一面牆平移；點地板或按 Esc 回到走廊；右下角平面圖可直接前往展廳。
- 調整外觀：`museum.js` 開頭「可調整的設定」有牆色、牆高、畫作大小與間距。牆面燈光、陰影與地板倒影由瀏覽器即時計算，不需要額外圖檔。
- `images/wall/` 是掛在牆上與圖鑑卡片用的輕量版（最長邊 1280px），對照表在 `data/wall.json`；詳細頁仍顯示原圖。素材管理匯出的更新包會自動附上。若你手動換掉某張原圖，請刪除 `data/wall.json` 裡對應的那一行，網站就會改用新的原圖。
- 改過 app.js、museum.js 或 CSS 後，請把 `index.html` 裡對應的 `?v=20261224b` 換成新數字，訪客才不會拿到瀏覽器暫存的舊檔。
- 瀏覽器不支援 WebGL 時，會自動改開圖鑑。

個人 AI 圖像風格與提示詞圖鑑。純 HTML、CSS、JavaScript、JSON；不需要後端、API Key、外部圖床、npm 或套件安裝。

## V1.3 更新
- 85 種風格、7 個主題分類。STYLE-001–055 為 1448 × 1086 PNG；STYLE-056–085 為 1752 × 2336 直式海報 JPEG。
- STYLE-056–085 為 2026-12-22 新增的 30 種海報風格，通用 Prompt 為使用者提供的原文（去掉開頭的主題欄位）。
- 完整保留 V1.2 的 25 張原圖，新增 STYLE-026–055。
- 每種風格包含通用風格 Prompt、可替換式 Prompt 模板、核心關鍵詞與實際生成原始 Prompt。舊版的完整英文範例也保留。原始圖皆以地中海工作室作為共同風格比較主題。
- 通用 Prompt 不限定輸入主題；可替換模板提供主題、場景、配色、構圖、光影、比例及文字需求欄位。
- 卡片可直接複製通用風格 Prompt；詳細頁可分別複製每種提示詞。Prompt Studio 支援自由主題、場景、自訂配色及原本的構圖、光影、比例選項。Studio 不會自動翻譯中文或呼叫 AI。
- 既有搜尋、分類、排序、收藏、比較、素材管理及匯入／匯出機制保留；新增的提示詞欄位也包含於草稿與 JSON 匯出。
- 原始色票為建議值，不是從圖像精確取樣。圖片是 AI 生成作品，不是真實攝影或工藝品。生成結果因模型而異。

## 目錄
- index.html、style.css、app.js：網站程式
- museum.js、museum.css：3D 美術館
- assets/：three.js 與中英文字型（皆為本機檔案）
- THIRD-PARTY.md：引用的開源專案與授權
- data/styles.json：85 種風格資料
- images/：85 張本機高清原圖；images/wall/ 為輕量版
- references/：三張 AI 生成的風格預覽圖，供第 01–05、16–25 種原始生成指令搭配使用
- IMAGE-CREDITS.md：圖片來源說明
- .nojekyll：GitHub Pages 靜態發布設定

## VS Code 本機測試
1. 解壓完整專案，以 VS Code「檔案 → 開啟資料夾」選取解壓後的專案資料夾。
2. 在 index.html 上按右鍵，選 Open with Live Server。
3. 勿直接雙擊 index.html：瀏覽器 file:// 可能阻擋 JSON 讀取。

## GitHub Pages 發布或更新
1. 若是既有 repository，先備份現有檔案及自行新增的素材。若已有瀏覽器草稿，先匯出備份。
2. 將此 ZIP 解壓後的全部檔案及資料夾放在 repository 根目錄（index.html 應位於根目錄）。自行新增的 JSON 資料需合併，避免直接覆蓋。
3. Commit / Push。新 repository 請在 Settings → Pages 使用 Deploy from a branch、main、/(root)。
4. 等 GitHub 顯示發布成功，再開啟網站。
5. 若同一瀏覽器仍顯示舊資料，確認新增素材已發布，先匯出自訂草稿備份，再到「素材管理 → 還原網站資料」。此操作會清除本機草稿，不清除收藏。
6. GitHub Pages 內容可能公開；不要放入保密圖片、個資或提示詞。

## 後續新增素材
方式 A：網站「素材管理」→ 新增風格／編輯 → 上傳本機圖片 → 儲存至瀏覽器草稿 → 下載更新包 ZIP。解壓後將 data/ 內檔案覆蓋正式資料，並將 images/ 中新增檔案合併至專案（保留既有圖片），再 Commit / Push。若在網站刪除風格，JSON 不再引用該圖片，但原圖不會自動從 GitHub 刪除。

方式 B：直接編輯 data/styles.json 並將圖片放入 images/。採用 STYLE-086 等唯一編號，使用相對路徑 images/style-086.png。欄位 stylePrompt 為通用提示詞、templatePrompt 為可替換模板、core 為關鍵詞、originalPrompt 為實際生成文字、prompt 為完整英文範例。

## 限制
- 編輯與上傳暫存於本機 IndexedDB，收藏使用 localStorage，不跨裝置自動同步。
- 舊版草稿不會被新版自動覆寫；備份後還原網站資料可載入新版正式內容。
- 匯出更新包不包含未修改的原圖與網站程式，勿用它取代完整專案。
- 匯入 JSON 不會一併匯入圖片。圖片需另放入 images/。
