# Cubiio Studio v0.9.0

[開啟 Cubiio Studio](https://pfsin555.github.io/Cubiio-Studio/)

首次開啟時選擇機型。下次從主網址進入時會沿用上次的選擇。裝置頁左上角可切換機型。切換前請先儲存作品、完成目前作業並中斷連線。切換時會重新載入工作區。

| 機型 | 連線 | 工作區 |
| --- | --- | --- |
| [Cubiio](https://pfsin555.github.io/Cubiio-Studio/?model=1) | 藍牙 BLE，USB 用於韌體更新 | 100 × 100 mm，中心原點 |
| [Cubiio 2](https://pfsin555.github.io/Cubiio-Studio/?model=2) | Wi-Fi、USB | A4、A3 |
| [Cubiio 3](https://pfsin555.github.io/Cubiio-Studio/?model=3) | Wi-Fi、USB | 標準、旋轉軸、直線軸 |

## 使用與離線操作

- 建議用新版桌面 Chrome 或 Edge，並允許需要的裝置或區域網路權限。能否連線取決於瀏覽器、作業系統及機台韌體。裝置仍需由使用者選擇並連線。
- [下載單檔 index.html](https://github.com/pfsin555/Cubiio-Studio/blob/main/docs/index.html) 後可直接用新版瀏覽器開啟。三個機型都已內嵌，離線時也能第一次開啟任一機型。實機連線依瀏覽器的權限和裝置環境而定，建議從 HTTPS 網站操作。
- GitHub Pages 版另提供安裝圖示和離線快取。透過瀏覽器安裝 Studio 後可從桌面開啟。
- 共用明暗和語言偏好。日文僅適用於支援的機型。機型專屬的加工設定、座標、檔案與連線程式分開處理。同一個分頁只啟動一套控制程式。畫布內容不會自動跨機型轉換。
- 這個專案只部署 WebApp。更新 Studio 不會更新機台韌體。各機型的韌體和更新說明請參考 [cubiio1R](https://github.com/pfsin555/cubiio1R)、[cubiio2R](https://github.com/pfsin555/cubiio2R)、[cubiio3R](https://github.com/pfsin555/cubiio3R)。

## 維護與部署

GitHub Pages 發布來源為 `main` 的 `/docs`。直接部署已建置的靜態檔案，不需後端。完整應用程式為單一 `docs/index.html`。同目錄的 manifest、圖示與 service worker 只供網站版安裝和快取使用。

使用 Node.js 22 或更新版本，從儲存庫根目錄執行以下指令。

```sh
node src/build.mjs
node src/verify.mjs
```

`src/sources.json` 固定三份上游 HTML 的 commit、Git blob 與版本。建置時下載並驗證原檔，將頁首和機型操作介面整合，再輸出至 `docs/`。離線建置可先把原始 HTML 放在 `input/1.html`、`input/2.html` 與 `input/3.html`，再使用 `node src/build.mjs --local`。

更新時一併檢查 `src/build.mjs` 的整合點、Studio 版本及授權聲明，重新建置及測試後提交 `src/` 與 `docs/`。快取以內容雜湊區分。測試涵蓋單檔依賴檢查、三個內嵌模組解壓、截斷檔案拒絕和原始腳本語法。實機連線與加工需另行驗證。

原始授權見 [NOTICE](src/NOTICE.txt)。各機型內嵌的第三方授權聲明保留於對應模組。
