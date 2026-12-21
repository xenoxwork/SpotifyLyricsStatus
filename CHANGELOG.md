# Changelog

## 1.8.5 — 2026-12-21

- **Önceki durum yakalama artık geçmiş oturumu bekliyor:** `capturePreviousStatus()` ilk açılışta kayıtlı durum (IndexedDB) yüklenmeden çalışmıyor; yükleme bittiğinde durum hâlâ bizim yazdığımız satırlardan birini gösteriyorsa (Discord bazen bir önceki yazımıza geri dönebiliyor) o da "önceki durum" sayılmıyor. Böylece duraklatınca eski bir söz satırı geri yazılmıyor.
- 51 test.

## 1.8.4 — 2026-12-21

- **Eski hatalı kayıt temizlenir:** kalıcı durum artık `recentWrites` + sürüm damgası (`v: 2`) ile saklanıyor; eski sürümlerden kalan (kendi satırımızı "önceki durum" olarak tutan) kayıt yüklemede bir kez atılır. Böylece duraklatınca eski bir söz satırı geri yazılmaz.
- 51 test.

## 1.8.3 — 2026-12-21

- **"Durum değişiyor sonra eski haline dönüyor" düzeltildi:** plugin kendi yazdığı son satırı "kullanıcının önceki durumu" sanabiliyordu (Discord yeniden başlayınca ya da geri yükleme yazımı henüz uygulanmadan). Sonra her duraklatma/şarkı değişiminde o eski satırı geri yazıyordu. Artık yazdığımız metin `localStorage`'da da tutuluyor ve `capturePreviousStatus()` kendi satırımızı asla "önceki durum" olarak kaydetmiyor; eski sürümlerden kalan hatalı kayıt da yüklemede atılıyor.
- **Şarkı değişiminde gereksiz geri dönüş yok:** "şimdi çalıyor" satırı açıkken (varsayılan) yeni şarkının satırı eski satırın üzerine doğrudan yazılıyor; arada kullanıcının kendi durumuna dönülmüyor.
- 51 test.

## 1.8.2 — 2026-12-21

- **Sözler gelene kadar şarkı adı artık her kurulumda görünür:** yeni `fallbackEnabled` anahtarı (varsayılan açık) eklendi; `fallbackFormat` boş bırakılsa bile yerleşik `🎵 {title} — {artist}` şablonu kullanılır. Eski sürümlerden kalan `fallbackFormat: ""` ayarı yüzünden şarkı adı görünmüyordu — artık görünüyor. Kapatmak için `fallbackEnabled` kapatılır.
- 51 test.

## 1.8.1 — 2026-12-21

- **Kurulum güncelleme modunu tanır:** `install.ps1` kurulu Vencord dist'inde SpotifyLyricsStatus'u görürse "Güncelleme: kurulu vX → vY (ayarların korunur)" der; kurulu sürüm `spotifyLyricsStatus-install.json` içinde saklanır, güncelse "zaten kurulu ve güncel" yazar. İlk kurulumda "İlk kurulum" notu düşer. Ayarlara dokunulmaz.
- 51 test.

## 1.8.0 — 2026-12-21

- **Boş durumdayken sözlerin görünmemesi düzeltildi:** kullanıcının önceki özel durumu boşken Discord yazdığımız satırı henüz göstermiyorsa (yavaş ayar kaydı ya da başarısız yazımın bekleme süresi) bu artık "geri alma" sayılmıyor; eskiden birkaç sayımda plugin şarkı boyunca susuyordu. Bekleme süresinde geri alma sayacı işlemiyor, şarkı değişince sıfırlanıyor.
- **Sözler gelene kadar / söz yokken şarkı adı:** `fallbackFormat` varsayılanı artık `🎵 {title} — {artist}`. Sözler yüklenirken, senkron söz yoksa ya da şarkıda söz bulunamazsa o anki şarkı adı-sanatçı görünür (alanı boş bırakırsan eski davranış: durumuna dokunulmaz).
- **Kurulum en son sürümü indirir:** `install.ps1` GitHub'daki son Release'i kontrol eder; klasördeki sürüm eskiyse son sürümün ZIP'ini indirip onun plugin kaynağını derler (internet yoksa klasördeki kaynakla devam eder).
- 51 test.

## 1.7.0 — 2026-12-21

- **Çeviri aç/kapa + dil listesi:** `translateEnabled` (varsayılan **açık**) ve `translateTo` artık bir seçim listesi (Türkçe varsayılan; English, Deutsch, Français, Español, Italiano, Português, Русский, العربية, 日本語, 한국어, 中文). Eskiden `translateTo` boş bırakıldığı için çeviri kullanıcılarda "kapalı" görünüyordu.
- **Çeviri dayanıklılığı:** satır çevirisi artık üç Google uç noktasını sırayla dener (anahtarlı `translate-pa` → anahtarsız `gtx` → `clients5`); biri engellenir veya anahtar düşerse diğeri devreye girer.
- **Kurulum (`install.ps1` + yeni `KURULUM.cmd`):** çift tıklamayla çalışan `KURULUM.cmd` eklendi; pencere artık hata/sonuçta kapanmıyor (Enter bekliyor); `pnpm` yoksa `npm i -g pnpm` ile kuruluyor; `git` yoksa Vencord kaynağı zip olarak indiriliyor; Discord açıksa kurulum öncesi kapatılıp sonra yeniden başlatılıyor (dosya kilidi yüzünden kopyalama başarısız olmuyor); kopyalama sonrası kurulu `renderer.js` doğrulanıyor.
- 51 test.

## 1.6.0 — 2026-12-20

- **Intro şarkı şeridi (`introFormat` + `introSeconds`)**: sözler başlamadan önce (şarkının girişinde) istediğin şablon görünür — örn. `🎵 {title} — {artist}`. İlk söz satırı başlayınca hemen durur; `introSeconds` dolunca `fallbackFormat`'a (o da boşsa kullanıcının kendi durumuna) döner.
- **Duraklama toleransı (`pauseGraceSec`, varsayılan 3 sn)**: müzik kısa süre duraklayınca (seek, reklam, iki şarkı arası) durum hemen değişmez, satır ekranda kalır; süre dolarsa önceki duruma dönülür. Yayıncı modu bu süreyi beklemeden anında temizler.
- **Yeni şablon değişkeni `{prev}`**: bir önceki söz satırı (`{next}` gibi).
- 51 test (8 yeni: `{prev}`, `pickStatusPhase`, `decidePause`).

## 1.5.1 — 2026-12-20

- **Sayaç çift sayım koruması:** sayaç servisi bazen artırmayı yapıp hata (500) döndürüyor; plugin artık dilimi istekten **önce** "kullanıldı" olarak işaretliyor → dilim başına en fazla bir ping, tek cihaz asla iki kez sayılmaz.
- **Site dayanıklılığı:** sayaç servisi hata verirse site son bilinen değeri gösterir (localStorage), "—" ya da 0'a düşmez; 404 = "henüz ping yok" (0) olarak ayrıştırılır.
- 43 test.

## 1.5.0 — 2026-12-20

- **Aktif kullanıcı sayacı düzeltildi:** eski sürüm "son iki saat kovasını" topladığı için tek cihaz saat başında 2 görünebiliyordu. Artık **10 dakikalık UTC dilimleri** kullanılıyor: plugin dilim başına en fazla bir kez ping atar (dakikada bir kontrol), site yalnızca **içinde bulunduğumuz dilimi** gösterir (dilim henüz boşsa bir öncekine bakar) ve 60 saniyede bir kendini yeniler. Tek cihaz = 1.
- `shareAnonymousStats` açıklaması ve site metinleri güncellendi ("Şu an aktif · son 10 dk").
- 43 test.

## 1.4.1 — 2026-12-20

- **Güvenlik/sağlamlık:** `applyUpdate` artık `vencordDir`'in gerçek bir Vencord deposu olduğunu doğrular (`package.json` adı `vencord` + `scripts/build/build.mjs`); `pnpm` yalnızca böyle bir klasörde çalıştırılır.
- Güncellemede yeni manifestoda olmayan eski `.ts/.tsx` dosyaları plugin klasöründen temizlenir (derleme hatasında geri yüklenir); `install.ps1` da aynı temizliği yapar.
- Heartbeat başlangıç zamanlayıcısı plugin durunca temizlenir (sızıntı yok).
- 43 test.

## 1.4.0 — 2026-12-20

- **Otomatik GitHub Releases**: `.github/workflows/release.yml` — `PLUGIN_VERSION` değişince aynı sürüm için Release (kaynak ZIP + `update.json`) oluşturur; sürüm notları CHANGELOG'dan alınır. GitHub Actions hesapta kilitliyse (billing) aynı işi `node tools\make-release.mjs` yerel olarak yapar; `tools\publish.ps1` push sonrası bunu otomatik çağırır.
- **Anonim aktif kullanıcı sayacı**: plugin saatte en fazla bir kez `abacus.jasoncameron.dev` üzerindeki saatlik kovaya anonim ping atar (`shareAnonymousStats` ayarı, varsayılan açık); sitede "son 1 saatte aktif" sayısı görünür. Kimlik/ID gönderilmez.
- **Yeni site tasarımı** (`docs/`): animasyonlu durum kartı, canlı istatistikler (aktif kullanıcı + GitHub indirme sayısı), Releases listesi, CSP meta etiketi, kopyalamaya telif atfı.
- 43 test.

## 1.3.0 — 2026-12-20

- **GitHub Pages sitesi** (`docs/`): tanıtım, özellikler, kurulum, ayarlar, güvenlik/doğrulama bölümleri; kopyalanan metne otomatik telif atfı eklenir; parmak izi sitede gösterilir.
- **İmza güçlendirmesi:** `update.json` artık `author` + `discordId` alanlarını da taşır ve bunlar ikinci imzayla (`signatureWithNotes`) korunur; istemci bu bilgileri gömülü `INTEGRITY` ile karşılaştırır (farklı yazar → `yazar uyuşmuyor`).
- **Parmak izi:** `integrity.json` + `plugin/integrity.ts` + site aynı `fingerprint` değerini (imzanın ilk 16 hex'i) gösterir; ayarlardaki canlı önizlemede görünür.
- **Çalışma anı tutarlılık kontrolü:** imza geçerli olsa bile `INTEGRITY.version !== PLUGIN_VERSION` veya yazar farklıysa doğrulama başarısız sayılır.
- 43 test.

## 1.2.1 — 2026-12-20

- **Güncelleme kontrolü artık saatte bir** (başarılı kontrolden sonra 60 dk; hata olursa sonraki açılışta tekrar denenir).
- **Güvenlik sıkılaştırması:**
  - Sürüm notları (`notes`) artık ikinci bir Ed25519 imzasıyla (`signatureWithNotes`) korunuyor; imzasız not içeren `update.json` reddediliyor (eski istemcilerle uyumlu: `signature` alanı aynen duruyor).
  - `fetchLrclib` (≤ 2000 karakter yol) ve `fetchLyrica` (sanatçı/şarkı ≤ 300 karakter) için uzunluk sınırları eklendi.
  - Güncelleme manifestosu doğrulaması: `notes` yalnızca string ve ≤ 500 karakter olabilir.
- 41 test.

## 1.2.0 — 2026-12-20

- **Uzak güncelleme (GitHub)**: plugin `https://raw.githubusercontent.com/<owner>/<repo>/<branch>/update.json` adresinden imzalı güncelleme manifestosunu çeker; **Ed25519 imzası** gömülü açık anahtarla doğrulanmadan hiçbir dosya yazılmaz.
- Ayarlar: `updateRepo` (varsayılan `xenoxwork/SpotifyLyricsStatus`), `updateBranch` (`main`), `autoCheckUpdates` (açılışta 6 saatte bir kontrol + bildirim).
- Ayarlar sayfasında **Uzak güncelleme** paneli: "Güncellemeyi kontrol et" → "vX sürümünü kur" → `pnpm test:ts` + `pnpm buildStandalone` → dist yedekle + kopyala → "Discord'u yeniden başlat" düğmesi.
- Yayıncı aracı: `node tools/build-update.mjs "sürüm notu"` → imzalı `update.json` üretir (GitHub deposuna yüklenecek tek dosya).
- `install.ps1` artık `%APPDATA%\Vencord\spotifyLyricsStatus-install.json` dosyasına Vencord kaynak klasörünün yolunu yazar (uygulama içi güncelleyici bunu kullanır).
- Yeni şablon değişkenleri: `{elapsed}` (`1:23`), `{remaining}` (`-2:10`). 39 test.

## 1.1.0 — 2026-12-20

- **Şablon değişkenleri**: `{progress}` (8 bloklu ilerleme çubuğu `▰▰▰▱▱▱▱▱`), `{next}` (sıradaki satır), `{elapsed}` (`1:23`), `{remaining}` (`-2:10`).
- **Senkron kalibrasyonu**: `syncOffsetMs` (−1000…+1000 ms) — Bluetooth/gecikmeli ses için.
- **Hız güvenliği**: `maxUpdatesPerMinute` (varsayılan 30) sert tavanı, ±%10 jitter, hata halinde üstel geri çekilme (15→30→60→120 sn), önbellekteki şarkı değişiminde ara geri yükleme yazımını atlama.
- **Yapımcı imzası (Ed25519)**: `integrity.json` + `plugin/integrity.ts` manifestosu; plugin açılışta imzayı WebCrypto ile doğrular, ayarlarda "İmza: kutsalxenox ✓" gösterir. `tools/verify-integrity.mjs` ile herkes doğrulayabilir; `tools/sign-integrity.mjs` ile yeniden imzalanır. Özel anahtar proje dışında (`%USERPROFILE%\.spotify-lyrics-status\`).
- 32 saf mantık testi.

## 1.0.0 — 2026-12-20

İlk genel sürüm.

### Özellikler

- Spotify'da çalan şarkının **o anki söz satırını** Discord custom status'unda gösterir (250 ms'lik zamanlayıcı, satır başına anında güncelleme, varsayılan en kısa aralık 1 sn).
- Senkron söz kaynakları: **LRCLIB** (tam eşleşme → başlık temizleme → puanlı arama → `q` araması), yedek: **Lyrica**.
- Kalıcı söz önbelleği (IndexedDB): bulunan sözler 30 gün, bulunamayanlar 12 saat; açılışta süresi dolanlar temizlenir.
- **Önceki durumun korunması**: şarkı değişince, duraklatınca, plugin kapanınca geri yükleme; elle yazılan duruma saygı (2.5 sn teyitli); Discord ayarı geri alırsa otomatik yeniden yazma.
- **Çökme kurtarma**: önceki durum IndexedDB'de saklanır; force-kill sonrası kendi satırımız kullanıcının durumu sanılmaz.
- **Uzun satır kaydırma**: 128 karakteri aşan satırlar kelime sınırından bölünüp satır süresi boyunca sırayla gösterilir.
- **Şablon değişkenleri**: `{lyrics}`, `{original}`, `{progress}` (8 bloklu ilerleme çubuğu), `{next}` (sıradaki satır), `{title}`, `{artist}`, `{album}`.
- **Senkron kalibrasyonu**: `syncOffsetMs` (−1000…+1000 ms) ile Bluetooth/gecikmeli sese göre kaydırma.
- **Satır çevirisi** (`translateTo`): sıradaki 5 satır önceden çevrilir; `{lyrics}` / `{original}` şablon değişkenleri.
- **Yayıncı modu koruması** (`pauseInStreamerMode`): yayıncı modu açıkken duruma dokunulmaz.
- **Vencord Toolbox aksiyonları**: "Sözleri yenile", "Durumu geri yükle ve duraklat".
- **Hız güvenliği**: dakikada sert yazım tavanı (`maxUpdatesPerMinute`, varsayılan 30), ±%10 jitter, hata halinde üstel geri çekilme (15→30→60→120 sn), 5 ardışık revert'te susma. Discord'a plugin kaynaklı ek istek yok; yazım Discord'un kendi custom status ayarı üzerinden yapılır.
- Ayarlar sayfasında **canlı önizleme** (şarkı, konum, söz durumu, aktif satır, çeviri, o anki durum).
- Yalnızca Discord masaüstü için (`spotifyLyricsStatus.desktop` hedefi); 30 saf mantık testi (`node --test`).
