# Cubiio Studio v0.9.9

[開啟 Cubiio Studio](https://pfsin555.github.io/Cubiio-Studio/)

首次使用請先確認語言與外觀，再點選機型。下次開啟主網址時會沿用上次的選擇。可從右上角的「設定」切換繁體中文、English、日本語及深淺色。從左上角的機型名稱可切換機型，或單獨中斷連線。未連線時點選其他機型即切換，已連線時需確認斷線。機台忙碌或檔案傳輸中請先等候操作完成。切換會重新載入工作區，重要作品請先另存。

| 機型 | 連線 | 工作區 |
| --- | --- | --- |
| [Cubiio](https://pfsin555.github.io/Cubiio-Studio/?model=1) | 藍牙 BLE，USB 傳檔及韌體更新 | 100 × 100 mm，中心原點 |
| [Cubiio 2](https://pfsin555.github.io/Cubiio-Studio/?model=2) | Wi-Fi、USB | A4 300 × 210 mm、A3 420 × 300 mm |
| [Cubiio 3](https://pfsin555.github.io/Cubiio-Studio/?model=3) | Wi-Fi、USB | 標準、旋轉軸、直線軸 |

## 使用與離線操作

- 建議用新版桌面 Chrome 或 Edge，並允許需要的裝置或區域網路權限。能否連線取決於瀏覽器、作業系統及機台韌體。裝置仍需由使用者選擇並連線。
- [下載單檔 index.html](https://github.com/pfsin555/Cubiio-Studio/blob/main/docs/index.html) 後可直接用新版瀏覽器開啟。三個機型都已內嵌，離線時也能第一次開啟任一機型。實機連線依瀏覽器、機型、網路及韌體而定。
- 網站版另提供安裝圖示；安全來源另支援離線快取。透過瀏覽器安裝 Studio 後可從桌面開啟。
- 三款機型共用明暗和語言偏好。機型專屬的加工設定、座標、檔案與連線程式分開處理。同一個分頁只啟動一套控制程式。畫布內容不會自動跨機型轉換。
- 這個專案只部署 WebApp。更新 Studio 不會更新機台韌體。各機型的韌體和更新說明請參考 [cubiio1R](https://github.com/pfsin555/cubiio1R)、[cubiio2R](https://github.com/pfsin555/cubiio2R)、[cubiio3R](https://github.com/pfsin555/cubiio3R)。

## 畫布與專案

畫布上方提供新增、開啟及儲存。Cubiio 使用 `.c1pj`，Cubiio 2 使用 `.c2pj`，Cubiio 3 使用 `.c3pj`。各機型保留原本的加工輸出，僅 Cubiio 2 提供照片對位。瀏覽器自動草稿依機型與網站分開，清除網站資料或更換瀏覽器、主機時無法沿用，請先儲存專案檔。

設定頁顯示已連線機台回傳的韌體版本。Cubiio 連線後透過 VER 指令查詢，無法取得時顯示「—」。首代零點校正位於「設定 → 工程設定」。

## 自架主機

只需提供 `docs/index.html` 即可開啟編輯器。若機台透過 HTTP／WebSocket 通訊，可使用同網路的 HTTP 自架網站；要顯示主畫面圖示，請一併放入下列部署檔案。一般 HTTP 網域無法使用 service worker 離線快取。iPhone Safari 無法直接透過 Web Bluetooth 或 Web Serial 連線。Cubiio 2 和 Cubiio 3 的 Wi-Fi 控制需另測區域網路權限、跨來源存取及 HTTP / WebSocket 限制。若使用獨立 HTTP 主機，應先區分機台內建網頁和一般主機，避免自動連線到網站主機。

## 維護與部署

GitHub Pages 發布來源為 `main` 的 `/docs`。直接部署已建置的靜態檔案，不需後端。完整應用程式為單一 `docs/index.html`。同目錄的 manifest、圖示與 service worker 只供網站版安裝和快取使用。

使用 Node.js 22 或更新版本，從儲存庫根目錄執行以下指令。

```sh
node src/build.mjs
node src/verify.mjs
```

`src/sources.json` 固定三份上游 HTML 的 commit、Git blob 與版本。建置時下載並驗證原檔，將頁首和機型操作介面整合，再輸出至 `docs/`。離線建置可先把原始 HTML 放在 `input/1.html`、`input/2.html` 與 `input/3.html`，再使用 `node src/build.mjs --local`。

更新時一併檢查 `src/build.mjs` 的整合點、Studio 版本及授權聲明，重新建置及測試後提交 `src/` 與 `docs/`。快取以內容雜湊區分。測試涵蓋單檔依賴檢查、三個內嵌模組解壓、截斷檔案拒絕、原始腳本語法、加工尺寸邊界與各機型專案控制項。實機連線與加工需另行驗證。

原始授權見 [NOTICE](src/NOTICE.txt)。各機型內嵌的第三方授權聲明保留於對應模組。

自架網站可將 `docs/index.html`、`manifest.webmanifest`、`icon.svg`、`icon-192.png`、`icon-512.png` 與 `sw.js` 放在同一目錄。iPhone Safari 可使用「加入主畫面」；一般 HTTP 網域無法註冊 service worker，因此沒有離線快取。單獨的 `index.html` 仍可運作。

## HTTP 首頁

將 `src/home/index.html` 重新命名為 `home.html`，並與 `src/home/firmware-list.php` 放在 FTP 主目錄，與 Studio 的 `index.html`、`FW` 資料夾同一層。韌體分別放在 `FW/cubiio1/`、`FW/cubiio2/`、`FW/cubiio3/`，首頁會使用 `firmware-list.php` 自動讀取 `.bin`、`.hex`、`.uf2`、`.zip` 檔案；需要 HTTP 主機支援 PHP。PHP 不可用時會嘗試 HTTP 目錄列表（主機需允許列表）。相對路徑適用於 FTP 主目錄映射到網站子路徑的情況，例如 `/test/home.html`。若 Studio 位置不同，可修改首頁 `<meta name="studio-url" content="./index.html">`。`docs/home/` 為建置輸出。不要以 FTP 目錄是否存在推斷 HTTP 一定可瀏覽。
