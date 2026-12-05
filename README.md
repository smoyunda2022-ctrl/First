# Kum Ustası: Şifa Servisi — v1.2.0 (görsel güncelleme)

Oyun mantığı ve dengesi değişmedi; yalnızca grafik, efekt ve animasyon eklendi.

## Yenilikler
**Oyun sahnesi (`game/js/render.js`)**
- Metalik tıbbi monitör çerçevesi: vidalar, nabız gibi yanan durum ışığı (bant dolunca kırmızı yanıp söner)
- Monitör camı: tarama çizgileri, köşe gölgesi, üst parlama ve ara sıra geçen ışık yansıması
- Bölüm başında monitör "açılıyor" tarama çizgisi
- Konveyör bandı: dönen metal silindirler, uyarı lambaları, derinlik gölgesi, şişe gölgeleri
- Şişeler: sıvı yüzeyi parlaması, yükselen kabarcıklar, cam yansıması, dolmak üzereyken parlama
- Panodaki alınabilir şişeler hafifçe süzülür
- Işıklı kıvılcımlar, parıltı yıldızları, şişe tamamlanınca ışık sütunu, parlayan halkalar
- Kum akışında ışıma, mücevher kumunda parıltı yıldızları
- %25 / %50 / %75 iyileşmede kutlama efekti
- İyileşme anında monitör arkasından dönen altın ışınlar ve parıltı yağmuru
- Büyük yazılarda (KOMBO, ŞİFA BULDU!) degrade dolgu
- Arka planda süzülen ışık zerrecikleri

**Arayüz (`game/css/fx.css`, `game/js/fx.js`)**
- Menülerde süzülen ışık kabarcıkları ve artılar
- Giriş ekranı: kalp ritmi (EKG) çizgisi, parlayan başlık, logo halkası
- Düğmelerde parlama süpürmesi ve dokunma dalgası, OYNA düğmesinde nabız
- Ekran / pencere geçişlerinde yaylanma animasyonları, kartların sırayla belirmesi
- Sonuç penceresi: dönen ışık patlaması, yıldızlarda kıvılcım, skor ve XP sayacı
- Skor sıçraması, şeritli ilerleme çubuğu, alevlenen seri rozeti

"Animasyonları azalt" ayarı açıkken ağır efektler kapanır.
Performans: monitör çerçevesi önbelleğe alındı; kare süresi orijinal sürümle aynı seviyede.

## Paketleme
```bash
pip install cryptography
python3 tools/build_apk.py tools/base.apk game KEYSTORE.p12 PAROLA kumustasi release/KumUstasi-1.2.0.apk
```
`build_apk.py` orijinal APK'nin kod/kaynaklarını korur, `assets/game` klasörünü değiştirir,
sürümü 1.2.0 (kod 4) yapar, zipalign uygular ve APK Signature Scheme v2 ile imzalar.
