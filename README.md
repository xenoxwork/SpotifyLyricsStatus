<div align="center">

# 🎵 SpotifyLyricsStatus

**Spotify'da çalan şarkının o anki söz satırı — Discord özel durumunda.**

Vencord userplugin · Windows · Discord masaüstü

[![Sürüm](https://img.shields.io/github/v/release/xenoxwork/SpotifyLyricsStatus?style=for-the-badge&label=s%C3%BCr%C3%BCm&color=1ed760&labelColor=0b0b10)](https://github.com/xenoxwork/SpotifyLyricsStatus/releases/latest)
[![Testler](https://img.shields.io/badge/testler-51%2F51%20ge%C3%A7ti-1ed760?style=for-the-badge&labelColor=0b0b10)](#gelistirme)
[![Lisans](https://img.shields.io/badge/lisans-GPL--3.0--or--later-5865f2?style=for-the-badge&labelColor=0b0b10)](LICENSE)
[![İndirme](https://img.shields.io/github/downloads/xenoxwork/SpotifyLyricsStatus/total?style=for-the-badge&label=indirme&color=1ed760&labelColor=0b0b10)](https://github.com/xenoxwork/SpotifyLyricsStatus/releases)

[![Son sürümü indir](https://img.shields.io/badge/%E2%AC%87%20son%20s%C3%BCr%C3%BCm%C3%BC%20indir-1ed760?style=for-the-badge&labelColor=0b0b10)](https://github.com/xenoxwork/SpotifyLyricsStatus/releases/latest)
[![Demoyu izle](https://img.shields.io/badge/%E2%96%B6%20demoyu%20izle-1ed760?style=for-the-badge&labelColor=0b0b10)](https://xenoxwork.github.io/SpotifyLyricsStatus/#sec-1)
[![Siteyi aç](https://img.shields.io/badge/siteyi%20a%C3%A7-5865f2?style=for-the-badge&labelColor=0b0b10)](https://xenoxwork.github.io/SpotifyLyricsStatus/)
[![Değişiklikler](https://img.shields.io/badge/de%C4%9Fi%C5%9Fiklikler-CHANGELOG.md-6b7280?style=for-the-badge&labelColor=0b0b10)](CHANGELOG.md)

<a href="https://xenoxwork.github.io/SpotifyLyricsStatus/">
  <img src="assets/preview.png" alt="SpotifyLyricsStatus önizleme" width="860">
</a>

<sub>▶ <a href="https://xenoxwork.github.io/SpotifyLyricsStatus/#sec-1">Demo videosu</a> — Discord ve Spotify sözleri yan yana, durum satır satır değişirken (30 sn)</sub>

</div>

---

```
Spotify'da çalan:  "Never gonna give you up, never gonna let you down"
Discord durumun:   Never gonna give you up, never gonna let you down
```

Şarkı adı değil, dinlediğin satır yazılır; söz bir sonraki satıra geçtiği anda (≤ 250 ms) durum da değişir.

| | |
|---|---|
| **Yapımcı** | kutsalxenox — Discord ID `719161044798275636` |
| **Sürüm** | ![GitHub release](https://img.shields.io/github/v/release/xenoxwork/SpotifyLyricsStatus?color=1ed760) · [CHANGELOG.md](CHANGELOG.md) |
| **İmza** | Ed25519 — parmak izi sitede ve plugin ayarlarında görünür ([integrity.json](integrity.json)) |
| **Güncelleme** | uzaktan, imzalı — `update.json` ([update.json](update.json)) |
| **Site** | https://xenoxwork.github.io/SpotifyLyricsStatus/ (GitHub Pages, kaynak: `docs/`) |
| **Sürümler** | https://github.com/xenoxwork/SpotifyLyricsStatus/releases (her sürüm GitHub Release + ZIP + `update.json`) |
| **Lisans** | GPL-3.0-or-later ([LICENSE](LICENSE)) |

### ✨ v1.6.0'da yeni

- **Intro şarkı şeridi** — `introFormat` + `introSeconds`: ilk söz satırı başlayana kadar `🎵 {title} — {artist}` görünür.
- **Duraklama toleransı** — `pauseGraceSec` (varsayılan 3 sn): kısa duraklamada (seek, reklam, şarkı arası) durum titremez.
- **`{prev}`** — bir önceki söz satırı şablon değişkeni.

<details>
<summary><b>İçindekiler</b></summary>

- [Özellikler](#özellikler)
- [Gereksinimler](#gereksinimler)
- [Kurulum (Windows, önerilen)](#kurulum-windows-önerilen)
- [Ayarlar](#ayarlar)
- [Nasıl çalışır](#nasıl-çalışır)
- [Sorun giderme](#sorun-giderme)
- [Gizlilik](#gizlilik)
- [Güvenlik: Discord'a ne gidiyor, ban riski var mı?](#güvenlik-discorda-ne-gidiyor-ban-riski-var-mı)
- [Geliştirme](#gelistirme)
- [English (quick start)](#english-quick-start)

</details>

---

## Özellikler

- **Anlık satır senkronu** — 250 ms'lik zamanlayıcı, satır değiştiği anda durum güncellenir (varsayılan en kısa aralık 1 sn).
- **Senkron söz kaynakları** — önce [LRCLIB](https://lrclib.net) (tam eşleşme → başlık temizleme → puanlı arama → `q` araması), yoksa [Lyrica](https://lyrica.thororen.com) yedeği.
- **Kalıcı önbellek** — sözler IndexedDB'de saklanır (bulunan 30 gün, bulunamayan 12 saat); aynı şarkı tekrar çalınca anında gelir.
- **Önceki durumun korunması** — şarkı değişince / duraklatınca / plugin kapanınca önceki durumun geri yüklenir; elle yazdığın durum ezilmez; Discord ayarı geri alırsa plugin satırı tekrar yazar.
- **Duraklama toleransı** — `pauseGraceSec` (varsayılan 3 sn): kısa duraklamada (seek, reklam, şarkı arası) durum titremez, satır ekranda kalır; süre dolarsa önceki duruma dönülür.
- **Intro şarkı şeridi** — `introFormat` + `introSeconds`: ilk söz satırı başlayana kadar şarkı adı/sanatçı (veya istediğin şablon) görünür.
- **Sözler gelene kadar şarkı adı** — `fallbackEnabled` (varsayılan açık) + `fallbackFormat` (boş = `🎵 {title} — {artist}`): sözler yüklenirken, senkron söz yoksa ya da söz bulunamazsa o anki şarkı görünür; kapatınca kendi durumun korunur.
- **Çökme kurtarma** — Discord çökerse/force-kill edilirse sonraki açılışta ekranda kalan satırın plugin'e ait olduğu anlaşılır, senin gerçek durumun geri yüklenir.
- **Uzun satır kaydırma** — 128 karakteri aşan satırlar kırpılmaz; kelime sınırından bölünüp satır süresi boyunca sırayla gösterilir.
- **Şablon değişkenleri** — `{lyrics}`, `{original}`, `{progress}` (8 bloklu ilerleme çubuğu `▰▰▰▱▱▱▱▱`), `{prev}` (önceki satır), `{next}` (sıradaki satır), `{elapsed}` (`1:23`), `{remaining}` (`-2:10`), `{title}`, `{artist}`, `{album}`.
- **Senkron kalibrasyonu** — `syncOffsetMs` ile Bluetooth/gecikmeli sese göre sözleri öne/arkaya kaydırma.
- **Satır çevirisi (aç/kapa)** — `translateEnabled` (varsayılan **açık**) + `translateTo` dil listesi (Türkçe varsayılan; English, Deutsch, Français, Español, Italiano, Português, Русский, العربية, 日本語, 한국어, 中文). Sıradaki 5 satır önceden çevrilir; `{lyrics}` / `{original}` şablon değişkenleri vardır. Üç Google uç noktası sırayla denenir (biri engellenirse diğeri devreye girer).
- **Yayıncı modu koruması** — yayıncı modu açıkken duruma dokunulmaz.
- **Vencord Toolbox aksiyonları** — "Sözleri yenile", "Durumu geri yükle ve duraklat".
- **Uzak güncelleme (GitHub + Ed25519 imza)** — plugin açılışta `update.json`'u kontrol eder; güncelleme yalnızca yapımcının özel anahtarıyla imzalanmışsa kurulur (ayarlardan tek tıkla kontrol + kur + yeniden başlat).
- **Otomatik GitHub Releases** — `plugin/index.tsx` içindeki `PLUGIN_VERSION` değişip push edilince `.github/workflows/release.yml` aynı sürüm için Release (ZIP kaynak + `update.json`) oluşturur.
- **Anonim aktif kullanıcı sayacı** — plugin 10 dakikalık UTC dilimlerinde en fazla bir kez anonim bir sayaç pingi atar (`shareAnonymousStats`, kapatılabilir); sitede "şu an aktif" olarak görünür (içinde bulunduğumuz dilim; boşsa bir önceki dilim). Hiçbir kimlik gönderilmez, tek cihaz iki kez sayılmaz.
- **Canlı önizleme** — plugin ayarlarında şarkı, konum, söz durumu, aktif satır, çeviri ve o anki durum görünür.

---

## Gereksinimler

| Gereksinim | Not |
|---|---|
| Windows 10/11 | `install.ps1` PowerShell 5.1+ ile çalışır |
| Discord masaüstü + **Vencord** | Resmi installer ile kurulu olmalı: https://vencord.dev |
| Spotify hesabı Discord'a bağlı | Discord Ayarlar → Bağlantılar → Spotify |
| Discord'da Spotify etkinliği açık | Discord Ayarlar → Etkinlik Gizliliği → "Şu anda oynadığım oyunu durum mesajı olarak göster" |
| Node.js ≥ 22 | Sadece derleme için. `pnpm` yoksa `npm i -g pnpm` ile kurulur; Vencord kaynağı git yoksa zip olarak indirilir |

> Eklenti yalnızca Discord masaüstü içindir (`spotifyLyricsStatus.desktop` hedefi); web Vencord'da görünmez.

---

## Kurulum (Windows, önerilen)

1. Vencord'u kur: https://vencord.dev → **Install** → Windows. Discord'u bir kez açıp Ayarlar → Vencord bölümünün göründüğünü doğrula.
2. Bu klasörü bir yere çıkar (örn. `C:\SpotifyLyricsStatus`).
3. **`KURULUM.cmd` dosyasına çift tıkla** — gerisini kendisi yapar (PowerShell'i `Bypass` ile açar, pencere hata/sonuçta kapanmaz, Discord açıksa kapatıp kurar ve yeniden açar). Klasördeki sürüm eskiyse GitHub'daki **son sürümü indirip onu kurar**. Plugin zaten kuruluysa **güncelleme modu**na geçer ("Güncelleme: kurulu vX → vY"), ayarların korunur; kurulu sürüm `%APPDATA%\Vencord\spotifyLyricsStatus-install.json` içinde tutulur.

   İstersen PowerShell'den de çalıştırabilirsin:

```powershell
powershell -ExecutionPolicy Bypass -File "C:\SpotifyLyricsStatus\install.ps1"
```

   Discord'u otomatik kapatıp açmak için:

```powershell
powershell -ExecutionPolicy Bypass -File "C:\SpotifyLyricsStatus\install.ps1" -RestartDiscord
```

4. Discord'u tamamen kapatıp yeniden aç (tepsi simgesi dahil).
5. **Ayarlar → Vencord → Plugins → SpotifyLyricsStatus** açık olmalı (varsayılan olarak açık gelir).
6. Spotify'da bir şarkı başlat ve profiline bak.

`install.ps1` sırayla şunu yapar:

1. Node ≥ 22, pnpm, git ve `%APPDATA%\Vencord\dist` var mı kontrol eder.
2. `.\vencord` yoksa `git clone --depth 1 https://github.com/Vendicated/Vencord.git` ile indirir.
3. `plugin\*` dosyalarını `vencord\src\userplugins\spotifyLyricsStatus.desktop\` altına kopyalar.
4. `pnpm install --frozen-lockfile` (ilk seferde), `pnpm test:ts`, `pnpm buildStandalone` çalıştırır.
5. `vencord\dist\renderer.js` ve `patcher.js` içinde `SpotifyLyricsStatus` geçtiğini doğrular.
6. `%APPDATA%\Vencord\dist` klasörünü `dist-backup-<tarih>` olarak yedekler, yeni build'i üzerine kopyalar.
7. `tools\disable-autoupdate.mjs` ile Vencord otomatik güncellemesini kapatır (resmi güncelleme custom build'i silmesin diye).

### `install.ps1` seçenekleri

| Parametre | Açıklama |
|---|---|
| `-RestartDiscord` | Kurulumdan sonra Discord'u kapatıp yeniden açar |
| `-UpdateVencord` | `.\vencord` içinde `git pull --ff-only` çalıştırır (Discord güncellemesinden sonra gerekir) |
| `-SkipBuild` | Derlemeden yalnızca mevcut `vencord\dist` build'ini kopyalar |
| `-KeepAutoUpdate` | Vencord otomatik güncellemesini kapatmaz (sonraki Vencord sürümü plugin'i siler) |

Discord yeni bir sürüme güncellendikten sonra Vencord'un yeni sürüme ihtiyacı olursa:

```powershell
powershell -ExecutionPolicy Bypass -File "C:\SpotifyLyricsStatus\install.ps1" -UpdateVencord -RestartDiscord
```

### Elle kurulum (`install.ps1` kullanmadan)

1. Vencord'u klonla: `git clone --depth 1 https://github.com/Vendicated/Vencord.git`
2. `plugin\` klasörünü `Vencord\src\userplugins\spotifyLyricsStatus.desktop\` olarak kopyala.
3. `Vencord` içinde: `pnpm install --frozen-lockfile`, `pnpm test:ts`, `pnpm buildStandalone`.
4. `Vencord\dist\` içinden şu dosyaları `%APPDATA%\Vencord\dist\` üzerine kopyala:
   `patcher.js`, `patcher.js.LEGAL.txt`, `patcher.js.map`, `preload.js`, `preload.js.map`,
   `renderer.js`, `renderer.js.LEGAL.txt`, `renderer.js.map`, `renderer.css`, `renderer.css.map`.
5. `node tools\disable-autoupdate.mjs` çalıştır.
6. Discord'u tamamen kapatıp aç.

---

## Ayarlar

Discord → Ayarlar → Vencord → Plugins → **SpotifyLyricsStatus** → dişli simgesi.

| Ayar | Varsayılan | Açıklama |
|---|---|---|
| `statusFormat` | `{lyrics}` | Çalınan satır için şablon. Değişkenler: `{lyrics}`, `{original}`, `{progress}`, `{prev}`, `{next}`, `{elapsed}`, `{remaining}`, `{title}`, `{artist}`, `{album}`. Örn: `♪ {lyrics}` veya `{progress} {lyrics}` |
| `syncOffsetMs` | `0` | Söz senkron kayması (ms, −1000…+1000). Bluetooth kulaklıkta ses gecikirse `+200…+400`; söz erken geliyorsa negatif |
| `translateEnabled` | açık | Sözleri seçilen dile çevir (Google Translate). Kapatınca orijinal satır gösterilir |
| `translateTo` | `tr` | Çeviri dili: Türkçe, English, Deutsch, Français, Español, Italiano, Português, Русский, العربية, 日本語, 한국어, 中文 (listeden seçilir) |
| `fallbackEnabled` | açık | Sözler gelene kadar / söz yokken şarkı adını göster. Kapatınca kendi durumun korunur |
| `fallbackFormat` | `🎵 {title} — {artist}` | Sözler gelene kadar / söz yokken gösterilecek şablon. Boş bırakılsa bile varsayılan şablon kullanılır |
| `introFormat` | *(boş)* | İlk söz satırı başlayana kadar gösterilecek şablon (en fazla `introSeconds` sn). Boş = kapalı. Örn: `🎵 {title} — {artist}` |
| `introSeconds` | `10` | Intro şablonunun en fazla gösterileceği süre (3–60 sn). İlk söz satırı başlayınca hemen durur |
| `emoji` | *(boş)* | Durumun yanına eklenecek tek Unicode emoji (örn. `🎵`) |
| `scrollLongLines` | açık | 128 karakteri aşan satırları kırpmak yerine satır süresi boyunca parça parça kaydırır |
| `minUpdateIntervalSec` | `1` | İki durum güncellemesi arasındaki en kısa süre (1–30 sn). `1` = her söz satırında anında güncelle |
| `maxUpdatesPerMinute` | `30` | Dakikada en fazla durum yazımı (6–60, güvenlik tavanı). Discord hız sınırına takılmamak için |
| `restoreOnPause` | açık | Müzik duraklatılınca önceki duruma dön |
| `pauseGraceSec` | `3` | Duraklama toleransı (0–30 sn): müzik bu kadar kısa süre duraklarsa durum değişmez. `0` = hemen dön |
| `restoreOnStop` | açık | Plugin kapatılınca önceki duruma dön |
| `respectManualStatus` | açık | Durumu elle değiştirirsen bir sonraki şarkıya kadar bekle |
| `pauseInStreamerMode` | açık | Yayıncı modu açıkken duruma dokunma |
| `updateRepo` | `xenoxwork/SpotifyLyricsStatus` | Uzak güncelleme için GitHub deposu (`owner/repo`); `update.json` buradan çekilir |
| `updateBranch` | `main` | Güncelleme dosyasının bulunduğu dal |
| `autoCheckUpdates` | açık | Açılışta güncelleme kontrolü (başarılı kontrolden sonra saatte bir bildirim) |
| `debug` | kapalı | Konsola ayrıntılı log yaz (`[SpotifyLyricsStatus] ...`) |

Notlar:

- Discord custom status metni **2–128 karakter** olmak zorundadır. Tek karakterlik satırlar görünmez bir karakterle (`U+200B`) 2'ye tamamlanır, uzun satırlar `…` ile 128'e kırpılır (emoji ortadan bölünmez).
- LRC'deki boş satırlar (enstrümantal aralar) atlanır; ara sırasında son söylenen satır görünmeye devam eder.
- `minUpdateIntervalSec = 1` iken 1 saniyeden kısa süren satırlar atlanabilir; 0.5'in altına inilmez.

---

## Nasıl çalışır

```
Spotify (telefon/masaüstü/web)
        │  Discord'un Spotify soketi (SPOTIFY_PLAYER_STATE)
        ▼
Vencord SpotifyControls store ──► spotify.ts: şarkı + konum (ms, duraklatma/atlama dahil)
        │  (store boşsa yedek: PresenceStore'daki "Listening to Spotify" etkinliği)
        ▼
lyrics.ts: LRCLIB /api/get → /api/search (puanlı) → Lyrica → bellek + IndexedDB önbelleği
        │  native.ts: istekler Electron ana sürecinde Node fetch ile atılır (CSP/CORS engelleyemez)
        ▼
lrc.ts: LRC zaman damgaları (veya Lyrica start_time'ları) → konuma göre aktif satır (ikili arama)
        ▼
text.ts: şablon → çeviri (varsa) → uzun satır bölme → 128 karakter / en az 2 karakter
        ▼
status.ts: Discord'un status.customStatus ayarı güncellenir → Discord presence'i kendisi yayınlar
```

- Durum yalnızca **görünen satır değiştiğinde** yazılır; token kovası `minUpdateIntervalSec` (varsayılan 1 sn) arayla 1 yazım + başlangıçta 2'lik burst.
- Yazım hata verirse 15 sn geri çekilme uygulanır.
- Yazdığımız metin yerine önceki durum / son yazdığımız satırlardan biri görünürse bu bir "geri alma"dır: satır tekrar yazılır (üst üste 5'te o şarkı için susulur).
- Bilinmeyen bir metin görünürse (kullanıcı elle yazmış) 2.5 sn teyit edilir, sonra bir sonraki şarkıya kadar beklenir.
- Plugin başladıktan sonraki ilk 20 sn'de elle değişiklik tespiti yapılmaz.

### LRCLIB eşleştirme sırası

1. Başlık varyantları: orijinal + temizlenmiş başlık (`(feat. …)`, `- Remastered 2011`, `[Radio Edit]`, `(Live …)`, `(Sped Up)` gibi ekler atılır).
2. `/api/get` — her başlık varyantı × tüm sanatçılar / ilk sanatçı ile tam eşleşme (albüm + süre ile birlikte).
3. `/api/search?track_name=&artist_name=` (her varyant) ve `/api/search?q=<başlık> <sanatçı>` — adaylar puanlanır: senkron söz (+1000), süre farkı (≤1.5 sn +150, ≤4 sn +60), albüm (+60), sanatçı (+25/sanatçı), başlık (+40/+15).
4. Senkron söz çıkmadıysa Lyrica denenir.
5. Sonuçlar bellek + IndexedDB'de tutulur (50 kayıt LRU; bulunan 30 gün, bulunamayan 12 saat). Ağ hatası önbelleğe yazılmaz; aynı şarkı çalarken 20 sn sonra tekrar denenir.

### Uzak güncelleme (GitHub)

Plugin güncellemeleri GitHub deposundaki tek bir imzalı dosyadan gelir:

```
https://raw.githubusercontent.com/<owner>/<repo>/<branch>/update.json
```

**Akış:** ayarlardaki "Güncellemeyi kontrol et" (veya açılıştaki otomatik kontrol) → ana süreç `update.json`'u indirir → **Ed25519 imzası** gömülü açık anahtarla doğrulanır → sürüm karşılaştırılır → "kur" denince dosyalar Vencord kaynak klasörüne yazılır, `pnpm test:ts` + `pnpm buildStandalone` çalıştırılır (hata olursa eski dosyalara geri dönülür), dist yedeklenip kopyalanır → "Discord'u yeniden başlat".

- **Güvenlik:** `update.json` yalnızca yapımcının özel anahtarıyla imzalanmışsa kabul edilir. GitHub deposu ele geçirilse, sahte `update.json` konsa veya araya girilse bile imza doğrulanmadığı için **hiçbir dosya yazılmaz** (`Güncelleme reddedildi: imza geçersiz`). Sürüm notları (`notes`) ayrıca ikinci bir imzayla (`signatureWithNotes`) korunur; imzasız not içeren manifesto reddedilir. Dosya adları doğrulanır (yol geçişi yok, yalnızca `.ts`/`.tsx`), özel anahtar yapımcının bilgisayarından çıkmaz. Güncelleme kontrolü **saatte bir** yapılır (başarılı kontrolden sonra; hata olursa bir sonraki açılışta tekrar denenir).
- **Vencord kaynak klasörü:** `install.ps1` kurulumda `%APPDATA%\Vencord\spotifyLyricsStatus-install.json` dosyasına yazar; uygulama içi güncelleyici bu yolu kullanır. (install.ps1 ile kurulmamış kopyalarda güncelleme "Vencord kaynak klasörü bulunamadı" der.)
- **Yayıncı olarak güncelleme çıkarmak:**
  1. `plugin/index.tsx` içindeki `PLUGIN_VERSION` değerini artır (örn. `1.4.1`) ve `CHANGELOG.md`'ye aynı sürüm başlığını ekle.
  2. `node tools\sign-integrity.mjs` (yeni `integrity.json` + `plugin/integrity.ts`).
  3. `node tools\build-update.mjs "sürüm notu"` → `update.json` üretilir.
  4. `node tools\build-site.mjs` (parmak izi + önizleme siteye işlenir).
  5. Commit + push (`tools\publish.ps1` push sonrası `tools\make-release.mjs`'i çağırır → GitHub Release + kaynak ZIP + `update.json` yüklenir). `.github/workflows/release.yml` de aynı işi GitHub Actions üzerinden otomatik yapar; hesapta Actions kilitliyse `make-release.mjs` yeterlidir.
- **Ayarlar:** `updateRepo` (varsayılan `xenoxwork/SpotifyLyricsStatus`), `updateBranch` (`main`), `autoCheckUpdates` (açık).

### Vencord Toolbox aksiyonları

Vencord Toolbox menüsünde **SpotifyLyricsStatus** grubu altında:

- **Sözleri yenile** — çalan şarkının söz önbelleğini siler ve yeniden çeker.
- **Durumu geri yükle ve duraklat** — kendi durumunu geri yazar ve bir sonraki şarkıya kadar susar.

---

## Sorun giderme

| Belirti | Olası neden / çözüm |
|---|---|
| Durum hiç değişmiyor | Spotify Discord'a bağlı mı? Discord'da Spotify etkinliği görünüyor mu? Discord'u tamamen kapatıp açtın mı? |
| Plugin listede yok | `install.ps1` çalıştırıldıktan sonra Discord yeniden başlatıldı mı? `%APPDATA%\Vencord\dist\renderer.js` içinde `SpotifyLyricsStatus` var mı? |
| "Sözler: söz bulunamadı" | Şarkı LRCLIB'de ve Lyrica'da yok (çok yeni/az bilinen parça). Varsayılan ayarlarda durumun değişmez |
| "Sözler: senkron söz yok" | Kaynaklarda yalnızca düz söz var; satır zamanı olmadığı için senkron gösterilemez |
| "Sözler: enstrümantal" | Parça enstrümantal işaretlenmiş; `fallbackFormat` boşsa durum değişmez |
| "söz kaynağına ulaşılamadı" | Ağ/DNS/zaman aşımı. 20 sn sonra otomatik tekrar dener |
| Sözler geç geliyor | `minUpdateIntervalSec` değerini 1 yap |
| Söz satırı atlanıyor | Satır süresi `minUpdateIntervalSec`'ten kısaysa normaldir |
| Durumum elle değiştirdiğimde geri gelmiyor | `respectManualStatus` açık; sonraki şarkıda plugin tekrar devralır. İstemiyorsan kapat |
| Durum takılı kaldı | Spotify'ı kapat / başka şarkı aç. `restoreOnPause` açıksa duraklatınca önceki duruma döner |
| Vencord güncellemesinden sonra plugin kayboldu | Otomatik güncelleme kapatılmamıştı. `install.ps1` tekrar çalıştırılır |
| Discord güncellendi, Vencord çalışmıyor | `install.ps1 -UpdateVencord -RestartDiscord` |
| Kurulum penceresi açılıp hemen kapanıyor / hiçbir şey olmuyor | `install.ps1`'i çift tıklamak yerine **`KURULUM.cmd`**'ye çift tıkla — pencere hata olsa da açık kalır ve mesajı gösterir (Node.js 22+, pnpm, Vencord kontrolü) |
| "Vencord kurulu değil" diyor | Vencord'u resmi installer ile kur (https://vencord.dev), Discord'u bir kez aç, sonra `KURULUM.cmd`'yi tekrar çalıştır |
| Çeviri görünmüyor | Ayarlarda `translateEnabled` açık mı ve `translateTo` doğru dil mi? Çeviri gelene kadar orijinal satır görünür; ilk satırda 1–2 sn sürebilir |

Konsol logları için `debug` ayarını aç: Discord geliştirici konsolu (Ctrl+Shift+I → Console → `[SpotifyLyricsStatus]`); aynı satırlar `%APPDATA%\discord\logs\renderer_js.log` içine de yazılır.

---

## Geri alma / kaldırma

- **Geçici kapatma:** Vencord → Plugins → SpotifyLyricsStatus'u kapat (`restoreOnStop` açıksa durumun geri yüklenir).
- **Eski Vencord'a dönüş:** `%APPDATA%\Vencord\dist-backup-*` klasörlerinden birinin içeriğini `%APPDATA%\Vencord\dist` üzerine kopyala ve Discord'u yeniden başlat.
- **Ayarlar yedeği:** `%APPDATA%\Vencord\settings\settings.json.bak-pre-lyrics` (ilk kurulum öncesi hâli).

---

## Gizlilik

- Hiçbir hesap bilgisi/token toplanmaz, hiçbir sunucuya veri gönderilmez (eklentinin kendi sunucusu yoktur).
- Yalnızca çalan şarkının adı/sanatçısı/süresi söz kaynaklarına (LRCLIB, gerekirse Lyrica), çeviri açıksa satır metni Google Translate ucuna (`translate-pa.googleapis.com`) sorgu olarak gider.
- İstekler Discord'un ana sürecinden yapılır; `lrclib.net`, `lyrica.thororen.com` ve `translate-pa.googleapis.com` Vencord CSP listesine eklenir.

---

## Güvenlik: Discord'a ne gidiyor, ban riski var mı?

**Kısa cevap:** Plugin Discord'a kendi başına hiçbir paket göndermez. Durum değişikliği, Discord istemcisinin "Set Custom Status" modalıyla yaptığı işin aynısıdır — istemci kendi bağlantısı üzerinden kendi ayarını kaydeder ve kendi presence'ını yayınlar. Self-bot değildir, hesap token'ı kullanmaz.

### Paket akışı

| Adım | Kim yapar | Ne gider |
|---|---|---|
| 1. Şarkı/konum okuma | Discord istemcisi (Spotify soketi) | Dışarıya istek yok |
| 2. Söz/çeviri alma | Plugin (ana süreç) | Yalnızca `lrclib.net`, `lyrica.thororen.com`, `translate-pa.googleapis.com` — **Discord'a değil** |
| 3. Durum yazımı | `status.customStatus` ayarı güncellenir | Discord istemcisinin kendi debounce'lu ayar kaydı (`PATCH /users/@me/settings-proto`) + kendi gateway bağlantısından presence güncellemesi (OP 3) |

- `RestAPI`, `FluxDispatcher`, gateway soketi, token veya `Authorization` başlığı **kullanılmaz** (kaynakta `grep` ile doğrulanabilir).
- Discord'un gördüğü tek şey: dinlerken özel durumunun söz satırlarıyla değişmesi — yani eklentinin amacı.

### Hız sınırları (yanlışlıkla bile aşılmaması için)

- Zamanlayıcı 250 ms; durum yalnızca görünen satır değiştiğinde yazılır.
- Token kovası: `minUpdateIntervalSec` (varsayılan 1 sn) + **±%10 rastgele jitter** (saat gibi düzenli olmasın diye).
- **Sert tavan:** son 60 saniyede en fazla `maxUpdatesPerMinute` (varsayılan 30) yazım. Discord'un belgelenmiş gateway sınırı bağlantı başına 120 olay/60 sn'dir; 30 bunun ¼'ü.
- Yazım hata verirse **üstel geri çekilme**: 15 → 30 → 60 → 120 sn; başarılı yazımda sıfırlanır.
- Discord ayarı sürekli geri alıyorsa (revert) üst üste 5 denemeden sonra o şarkı için susulur.
- Açılıştan sonraki ilk 20 sn'de ve elle durum değiştirdiğinde yazım yapılmaz.

**Discord'un kendi ayar kaydı sınırı:** İstemci günlüklerinde görüldüğü kadarıyla Discord'un ayar kaydı rotası (`/users/@me/settings-proto`) sıkı bir sınıra sahiptir (yaklaşık 10 saniyede bir kabul eder). Discord istemcisi bunu kendisi yönetir:

```
[PreloadedUserSettings] Updating status with delay 0
[PreloadedUserSettings] Scheduling save from markDirty
[PreloadedUserSettings] Persisting proto
[PreloadedUserSettings] Rate limited, scheduling retry   ← istemcinin kendi yeniden denemesi
```

Canlı presence (başkalarının gördüğü durum) yerel ayardan anında yayınlanır; sunucuya kalıcı kayıt birkaç saniye gecikebilir ve istemci `retry_after` sonrası en güncel değeri tekrar kaydeder. Bu 429'lar Discord istemcisinin kendi yeniden deneme mekanizmasıdır; plugin ek bir istek göndermez. Yine de yazım sayısını düşük tutmak için: aynı metin tekrar yazılmaz, şarkı değişiminde sözler önbellekteyse ara "geri yükleme" yazımı atlanır.

### Dürüst not

Vencord bir istemci modudur (Discord ToS açısından gri alan); Vencord kullanan herkes için geçerli olan durum bu eklenti için de aynen geçerlidir. Bu eklenti ek bir API yolu, token veya otomasyon eklemez; sadece kullanıcının kendi durumunu kendi istemcisi üzerinden, sınırların çok altında bir hızda değiştirir. Yine de hiçbir istemci modu için %100 garanti verilemez.

---

## Geliştirme

```
vencord-spotify-lyrics-status/
├── plugin/                  # userplugin kaynak kodu
│   ├── index.tsx            # plugin tanımı, ayarlar, 250 ms zamanlayıcı, durum makinesi
│   ├── spotify.ts           # çalan şarkı + konum (SpotifyControls store, yedek: presence)
│   ├── lyrics.ts            # LRCLIB (tam eşleşme → puanlı arama) + Lyrica yedeği + kalıcı önbellek
│   ├── lrc.ts               # LRC ayrıştırıcı, Lyrica satır eşleme, satır zamanı bulma (saf)
│   ├── text.ts              # şablon, kırpma, parçalama, başlık temizleme, durum evresi (saf)
│   ├── pause.ts             # duraklama toleransı kararı (saf)
│   ├── status.ts            # Discord custom status ayarını okuma/yazma
│   ├── translate.ts         # satır çevirisi + bellek/IndexedDB önbelleği
│   ├── integrity.ts         # imzalı yapımcı manifestosu (otomatik üretilir)
│   ├── updateCore.ts        # uzak güncelleme manifestosu doğrulama (Ed25519)
│   ├── updater.ts           # güncelleme istemcisi (renderer sarmalayıcı)
│   └── native.ts            # ana süreçte LRCLIB/Lyrica/çeviri/güncelleme istekleri + CSP izinleri
├── tests/                   # saf modüller için Node testleri (51 test)
│   ├── lrc.test.mjs
│   ├── pause.test.mjs
│   ├── text.test.mjs
│   └── update.test.mjs
├── tools/
│   ├── disable-autoupdate.mjs
│   ├── generate-author-key.mjs   # Ed25519 özel anahtar üretir (proje dışına)
│   ├── sign-integrity.mjs        # plugin dosyalarını hash'leyip imzalar (+ parmak izi)
│   ├── verify-integrity.mjs      # imzayı ve dosya hash'lerini doğrular
│   ├── build-update.mjs          # imzalı update.json üretir (GitHub'a yüklenir)
│   ├── build-site.mjs            # docs/ sitesine parmak izini ve önizlemeyi yazar
│   └── publish.ps1               # commit + GitHub'a push yardımcısı
├── docs/                    # GitHub Pages sitesi (index.html, style.css, app.js, preview.png)
├── assets/                  # önizleme görseli (preview.png + preview.svg)
├── integrity.json           # imzalı yapımcı manifestosu (+ parmak izi)
├── update.json              # imzalı uzak güncelleme manifestosu
├── install.ps1
├── CHANGELOG.md
├── LICENSE
└── README.md
```

Saf mantık testleri:

```powershell
node --test tests\lrc.test.mjs tests\pause.test.mjs tests\text.test.mjs tests\update.test.mjs
```

Son çalıştırma: **51 test, 51 geçti**.

### Yapımcı imzası (integrity)

- `plugin/integrity.ts` içinde **Ed25519** imzalı bir manifesto gömülüdür: yapımcı adı, Discord ID, sürüm, her kaynak dosyanın SHA-256'sı ve **parmak izi** (imzanın ilk 16 hex'i). Aynı parmak izi sitede ve ayarlardaki canlı önizlemede görünür → ikisinin aynı olduğunu gözle karşılaştırabilirsin.
- Açılışta imza doğrulandıktan sonra manifestonun sürümü `PLUGIN_VERSION` ile ve yazarı `kutsalxenox` ile karşılaştırılır; uyuşmazsa durum "DOĞRULANAMADI" olur.
- Plugin açılışta imzayı WebCrypto ile doğrular; ayarlardaki canlı önizlemede **"İmza: kutsalxenox ✓ (Ed25519 imzası doğrulandı)"** yazar (log: `Authorship signature: verified`).
- Herkes doğrulayabilir: `node tools\verify-integrity.mjs` → imza geçerliyse ve dosyalar değişmemişse `OK — kutsalxenox ... tarafından imzalanmış v1.1.0` yazar; tek bayt değişirse `DEGISTIRILMIS: <dosya>` / `DOGRULAMA BASARISIZ` ile çıkar.
- **Özel anahtar proje klasörünün dışındadır:** `%USERPROFILE%\.spotify-lyrics-status\author-private-key.pem` — zip'e/paylaşıma girmez, kimseyle paylaşılmaz. Yeni imza için: `node tools\sign-integrity.mjs` (plugin dosyaları her değiştiğinde çalıştırılmalı).
- **Dürüst sınır:** İstemci tarafı JavaScript (Vencord eklentileri dahil) teknik olarak %100 kırılamaz yapılamaz — kodu kendi bilgisayarında çalıştıran biri isterse değiştirebilir. Bu imza **kurcalamaya kanıt** sağlar: kopyalayıp "ben yaptım" diyen biri geçerli imza üretemez, orijinal dosyalarla karşılaştırıldığında hash'ler tutmaz ve GPL-3.0 telif başlıklarını kaldırmak lisans ihlali olur.

---

## Yasal

Bu eklenti topluluk yapımıdır; Vencord, Discord, Spotify, LRCLIB, Lyrica veya Google ile resmi bir bağlantısı yoktur. Söz verileri LRCLIB ve Lyrica'nın halka açık API'lerinden gelir. Vencord ile aynı lisans altındadır: **GPL-3.0-or-later**.

---

## English (quick start)

**SpotifyLyricsStatus** is a Vencord userplugin that shows the currently playing Spotify lyric line as your Discord custom status (updated on every line, ~250 ms tick, 1 s minimum interval).

1. Install [Vencord](https://vencord.dev) (official installer) and make sure it works in Discord.
2. Extract this folder, open PowerShell and run:
   `powershell -ExecutionPolicy Bypass -File .\install.ps1 -RestartDiscord`
3. Enable **SpotifyLyricsStatus** in Discord → Settings → Vencord → Plugins (on by default).
4. Play a song on Spotify (Spotify must be connected to Discord and "Display current activity" enabled).

Settings: `statusFormat` (`{lyrics}`, `{original}`, `{progress}`, `{prev}`, `{next}`, `{elapsed}`, `{remaining}`, `{title}`, `{artist}`, `{album}`), `translateTo` (e.g. `tr`, off by default), `fallbackFormat`, `introFormat` + `introSeconds` (now-playing line before the first lyric), `emoji`, `scrollLongLines`, `minUpdateIntervalSec`, `restoreOnPause`, `pauseGraceSec` (short pauses keep the line), `restoreOnStop`, `respectManualStatus`, `pauseInStreamerMode`, `debug`.

The site ([xenoxwork.github.io/SpotifyLyricsStatus](https://xenoxwork.github.io/SpotifyLyricsStatus/)) reads the latest release from the GitHub API and updates its version badge, release list and download count by itself.

Lyrics: [LRCLIB](https://lrclib.net) first, [Lyrica](https://lyrica.thororen.com) as fallback. Translations use the same Google endpoint as Vencord's Translate plugin. No data is collected; nothing is sent anywhere except the track metadata / line text needed for those lookups.

Author: **kutsalxenox** (Discord ID `719161044798275636`) · License: GPL-3.0-or-later
